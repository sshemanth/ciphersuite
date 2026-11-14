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
      <div className="fixed inset-0 bg-[#0F2A4A]/40" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg rounded-lg ep-modal overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 id="record-modal-title" className="font-display text-lg font-semibold text-[#111C2C]">
            {initialRecord ? `Edit ${entity.singularLabel.toLowerCase()}` : `Add ${entity.singularLabel.toLowerCase()}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded text-[#5A6578] hover:text-[#111C2C] hover:bg-[#F1F5F9]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded border border-[#FECACA] bg-[#FEE2E2] text-xs font-medium text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {entity.fields.map((field) => {
            const inputId = `field-${entity.key}-${field.key}`;
            const dynamicOpts = extraOptions?.[field.key];

            return (
              <div key={field.key}>
                <label htmlFor={inputId} className="block text-xs font-semibold text-[#111C2C] mb-1">
                  {field.label}
                </label>
                {field.type === 'select' ? (
                  <select
                    id={inputId}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    className="w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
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
                    className="w-full rounded border border-[#CBD5E1] bg-white p-3 text-sm text-[#111C2C] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
                  />
                ) : (
                  <input
                    id={inputId}
                    type={field.type}
                    value={values[field.key] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    className={`w-full h-9 px-3 rounded border border-[#CBD5E1] bg-white text-sm text-[#111C2C] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B] ${
                      field.type === 'number' ? 'font-mono' : ''
                    }`}
                  />
                )}
              </div>
            );
          })}

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-medium text-[#0F2A4A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {saving ? 'Saving…' : initialRecord ? 'Save changes' : `Create ${entity.singularLabel.toLowerCase()}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
