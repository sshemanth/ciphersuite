import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ModuleKey } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';

export interface AssistantConfiguration {
  settings: { businessType: 'saas' | 'retail' | 'general'; currency: string; unlockedDepartments: ModuleKey[] } | null;
  catalogs: Array<{id:string;name:string}>;
  warehouses: Array<{id:string;name:string}>;
}
export const DEPARTMENT_NAMES: Partial<Record<ModuleKey,string>> = {
  crm:'Sales',inventory:'Inventory',finance:'Finance',support:'Support',hr:'HR',projects:'Projects',recruitment:'Recruitment',
};

export function AssistantSettings({ configuration, allowedModules, onSave, onClose }: {
  configuration: AssistantConfiguration; allowedModules: ModuleKey[];
  onSave: (value:AssistantConfiguration)=>void; onClose: ()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [businessType,setBusinessType]=useState(configuration.settings?.businessType ?? '');
  const [currency,setCurrency]=useState(configuration.settings?.currency ?? '');
  const [departments,setDepartments]=useState<ModuleKey[]>(configuration.settings?.unlockedDepartments ?? []);
  const [catalog,setCatalog]=useState('');const [warehouse,setWarehouse]=useState('');
  const [saving,setSaving]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{dialog.current?.showModal();},[]);
  const save=async(event:FormEvent)=>{
    event.preventDefault();setSaving(true);setError('');
    try {
      await apiRequest('/api/ai/context',{method:'PUT',body:JSON.stringify({businessType,currency,unlockedDepartments:departments,
        catalogs:[...configuration.catalogs,...(catalog.trim()?[{name:catalog.trim()}]:[])],
        warehouses:[...configuration.warehouses,...(warehouse.trim()?[{name:warehouse.trim()}]:[])],
      })});
      onSave(await apiRequest<AssistantConfiguration>('/api/ai/context'));
      onClose();
    } catch(error) {setError(error instanceof Error?error.message:'Could not save settings.');}
    finally {setSaving(false);}
  };
  const input='block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm mt-1';
  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();if(!saving)onClose();}}
    aria-labelledby="assistant-settings-title" className="workspace-company-settings m-auto w-[min(94vw,600px)] max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 p-6 shadow-xl backdrop:bg-slate-100/30">
    <div className="flex items-center justify-between gap-3"><h2 id="assistant-settings-title" className="text-xl font-semibold text-slate-900">Company settings</h2>
      <button type="button" aria-label="Close settings" disabled={saving} onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button></div>
    <p className="mt-2 text-sm text-slate-700 font-medium">Set the business details and departments your team can use.</p>
    <form onSubmit={save} className="mt-5 space-y-5 text-sm text-slate-800 font-medium">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="business-type" className="block font-bold text-slate-900">Business type</label>
          <select id="business-type" required value={businessType} onChange={event=>setBusinessType(event.target.value)} className={input}>
            <option value="">Choose type</option><option value="saas">SaaS</option><option value="retail">Retail</option><option value="general">General</option>
          </select>
        </div>
        <div>
          <label htmlFor="business-currency" className="block font-bold text-slate-900">Currency</label>
          <select id="business-currency" required value={currency} onChange={event=>setCurrency(event.target.value)} className={input}>
            <option value="">Choose currency</option>{[...new Set(['AUD','USD','EUR','GBP','INR','NZD','CAD','JPY','SGD','KWD',...(currency?[currency]:[])])].map(code=><option key={code}>{code}</option>)}
          </select>
        </div>
      </div>
      <fieldset><legend className="font-bold text-slate-900 mb-2">Enabled departments</legend><div className="grid grid-cols-2 gap-3">
        {allowedModules.filter(key=>key in DEPARTMENT_NAMES).map(key=><label key={key} className="flex items-center gap-2 cursor-pointer text-slate-800 font-semibold">
          <input type="checkbox" checked={departments.includes(key)} onChange={event=>setDepartments(current=>event.target.checked?[...current,key]:current.filter(item=>item!==key))}/>{DEPARTMENT_NAMES[key]}</label>)}
      </div></fieldset>
      {businessType==='saas' && departments.includes('crm') && <label className="block font-bold text-slate-900">Subscription catalogs
        <span className="block text-sm text-slate-600 font-medium">{configuration.catalogs.map(item=>item.name).join(', ') || 'Add a catalog to organize your plans.'}</span>
        <input value={catalog} onChange={event=>setCatalog(event.target.value)} maxLength={120} placeholder="Add catalog name" className={input}/></label>}
      {businessType==='retail' && departments.includes('inventory') && <label className="block font-bold text-slate-900">Warehouses
        <span className="block text-sm text-slate-600 font-medium">{configuration.warehouses.map(item=>item.name).join(', ') || 'Add a warehouse for stock products.'}</span>
        <input value={warehouse} onChange={event=>setWarehouse(event.target.value)} maxLength={120} placeholder="Add warehouse name" className={input}/></label>}
      {error && <p role="alert" className="text-rose-700 font-bold">{error}</p>}
      <div className="flex justify-end gap-3"><button type="button" disabled={saving} onClick={onClose} className="px-4 py-2 font-semibold text-slate-700 hover:text-slate-950">Cancel</button>
        <button disabled={saving || !businessType || !currency} className="rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] px-4 py-2 font-semibold text-white disabled:opacity-50 shadow-xs cursor-pointer transition-all">{saving?'Saving…':'Save settings'}</button></div>
    </form>
  </dialog>;
}
