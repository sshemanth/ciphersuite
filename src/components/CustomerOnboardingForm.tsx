import { useState, type FormEvent } from 'react';
import type { WorkbenchResponse } from '../types/assistantWorkbench';

interface Props {
  fields: NonNullable<WorkbenchResponse['fields']>;
  disabled: boolean;
  onReview: (prompt:string) => void;
}

export function CustomerOnboardingForm({fields,disabled,onReview}:Props) {
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(fields.map(field=>[field.key,field.value??''])));
  const submit=(event:FormEvent)=>{
    event.preventDefault();
    onReview(fields.map(field=>`${field.key}=${values[field.key]?.trim()??''}`).join('; '));
  };
  return (
    <form onSubmit={submit} className="space-y-3" aria-label="Customer onboarding details">
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(field=>(
          <label key={field.key} className="block space-y-1 text-xs font-medium text-slate-700">
            <span>{field.label}</span>
            <input type={field.type} required disabled={disabled} maxLength={300}
              min={field.type==='number'?0:undefined} step={field.type==='number'?'any':undefined}
              value={values[field.key]??''}
              onChange={event=>setValues(current=>({...current,[field.key]:event.target.value}))}
              className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100" />
          </label>
        ))}
      </div>
      <p className="text-xs text-slate-700 font-medium">Choose an owner by their full company name. You can review every step before it runs.</p>
      <button type="submit" disabled={disabled} className="rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 shadow-xs cursor-pointer transition-all">Review onboarding</button>
    </form>
  );
}
