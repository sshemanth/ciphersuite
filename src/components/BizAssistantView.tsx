import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Bot, Check, CheckCircle2, FileText, Package, Plus, Receipt, Send, Settings2, Sparkles, X } from 'lucide-react';
import type { ModuleKey, UserRole } from '../types/bizsuite';
import type { WorkbenchResponse } from '../types/assistantWorkbench';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency } from '../utils/format';
import { AssistantSettings, DEPARTMENT_NAMES, type AssistantConfiguration } from './AssistantSettings';
import { CustomerOnboardingForm } from './CustomerOnboardingForm';
import { ExecutionReceiptCard } from './ExecutionReceiptCard';
import { DocumentVerificationView } from './DocumentVerificationView';

interface Props { companyName: string; allowedModules: ModuleKey[]; userRole?: UserRole; onOpenRecords?: (module: ModuleKey, entity: string) => void; }
interface Message { id: string; role: 'user' | 'assistant'; text: string; response?: WorkbenchResponse; }
function TaskForm({ response, disabled, onReview }: { response: WorkbenchResponse; disabled: boolean; onReview: (text: string) => void }) {
  const fields = response.fields || [];
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(field => [field.key, field.value || ''])));
  return <form className="stitch-task-form" aria-label={`${response.task?.label || 'Task'} details`} onSubmit={event => { event.preventDefault(); onReview(fields.map(field => `${field.key}=${values[field.key] || ''}`).join('; ')); }}><div>{fields.map(field => <label key={field.key}><span>{field.label}</span>{field.options ? <select required disabled={disabled} value={values[field.key]} onChange={event => setValues(old => ({...old, [field.key]: event.target.value}))}><option value="">Choose an option</option>{field.options.map(option => <option key={option}>{option}</option>)}</select> : <input required disabled={disabled} type={field.type} min={field.type === 'number' ? 0 : undefined} step={field.type === 'number' ? 'any' : undefined} maxLength={300} value={values[field.key]} onChange={event => setValues(old => ({...old, [field.key]: event.target.value}))} />}</label>)}</div><button className="stitch-button primary" disabled={disabled}>Review {response.task?.label.toLowerCase() || 'details'} <ArrowRight size={14} /></button></form>;
}
export function BizAssistantView({ companyName, allowedModules, userRole, onOpenRecords }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState('');
  const [current, setCurrent] = useState<WorkbenchResponse>();
  const [task, setTask] = useState<WorkbenchResponse['task']>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [configuration, setConfiguration] = useState<AssistantConfiguration>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tab, setTab] = useState<'assistant' | 'documents'>('assistant');
  const [retry, setRetry] = useState<{prompt: string; key: string; context?: WorkbenchResponse}>();
  const bottom = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  useEffect(() => { let active = true; apiRequest<AssistantConfiguration>('/api/ai/context').then(value => { if (active) setConfiguration(value); }).catch(() => {}); return () => { active = false; }; }, []);
  useEffect(() => { bottom.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'}); }, [messages, busy]);
  const send = async (text: string, requestKey?: string, context = current) => {
    if (sending.current || !text.trim()) return;
    sending.current = true; setBusy(true); setError(''); setPrompt('');
    const key = requestKey || crypto.randomUUID();
    if (!requestKey) setMessages(old => [...old, {id: crypto.randomUUID(), role: 'user', text}]);
    try {
      const response = await apiRequest<WorkbenchResponse>('/api/ai/assist', {method: 'POST', headers: {'X-Idempotency-Key': key}, body: JSON.stringify({prompt: text, ...(context?.threadId ? {threadId: context.threadId, revision: context.revision} : {})})});
      if (!response.handled) {
        setMessages(old => [...old, {id: crypto.randomUUID(), role: 'assistant', text: 'This action is not available in this conversation yet. Open its department to complete it with the record form.'}]);
      } else {
        setCurrent(response); if (response.task) setTask(response.task);
        setMessages(old => [...old, {id: crypto.randomUUID(), role: 'assistant', text: response.answer || 'Request processed.', response}]);
      }
      setRetry(undefined);
    } catch (cause) {
      setError((cause as Error).message);
      setRetry({prompt: text, key, context});
    } finally { sending.current = false; setBusy(false); }
  };
  const latest = messages[messages.length - 1];
  const completed = current?.receipt?.status === 'COMPLETED';
  const failed = !!current?.receipt && !completed;
  const review = !!current?.choices?.some(choice => choice.prompt === 'confirm');
  const step = completed ? 4 : review ? 2 : current?.fields ? 1 : 0;
  const suggestions = [
    {module: 'inventory' as ModuleKey, label: 'Add a product', hint: 'Grow your product catalog', icon: Package, prompt: 'Add a product'},
    {module: 'finance' as ModuleKey, label: 'Create an invoice', hint: 'Prepare and review a billing record', icon: Receipt, prompt: 'Create an invoice'},
    {module: 'finance' as ModuleKey, label: 'Review overdue payments', hint: 'See what needs following up', icon: FileText, prompt: 'Show overdue invoices'},
    {module: 'assistant' as ModuleKey, label: 'Find a company policy', hint: 'Answers from published knowledge', icon: Sparkles, prompt: 'Find our support SLA policy'},
  ].filter(suggestion => allowedModules.includes(suggestion.module));
  const submit = (event: FormEvent) => { event.preventDefault(); void send(prompt); };
  return <div className="stitch-page stitch-ai">
    <header className="stitch-page-header"><div><h1>AI workspace</h1><p>Your business context. A little help moving forward.</p></div><div className="stitch-header-actions">{userRole === 'admin' && <button className="stitch-button" onClick={() => setSettingsOpen(true)} disabled={!configuration}><Settings2 size={15} /> Settings</button>}<button className="stitch-button primary" disabled={busy} onClick={() => { setMessages([]); setCurrent(undefined); setTask(undefined); setError(''); setRetry(undefined); setPrompt(''); }}><Plus size={15} /> New conversation</button></div></header>
    <div className="stitch-tabs" role="tablist" aria-label="AI workspace views"><button role="tab" aria-selected={tab === 'assistant'} onClick={() => setTab('assistant')}>Assistant</button><button role="tab" aria-selected={tab === 'documents'} onClick={() => setTab('documents')}>Document tools</button></div>
    {tab === 'documents' ? <DocumentVerificationView companyName={companyName} allowedModules={allowedModules} userRole={userRole} onOpenRecords={onOpenRecords} /> : <>
      {configuration && !configuration.settings && <div className="stitch-notice">Business setup is needed before the assistant can create records. {userRole === 'admin' ? <button onClick={() => setSettingsOpen(true)}>Configure workspace</button> : 'Ask your administrator to configure your workspace.'}</div>}
      <section className="stitch-suggestions"><h2>What would you like to work on?</h2><div>{suggestions.map(suggestion => <button key={suggestion.label} disabled={busy || !!retry} onClick={() => void send(suggestion.prompt)}><span><suggestion.icon size={19} /></span><strong>{suggestion.label}</strong><small>{suggestion.hint}</small></button>)}</div>{allowedModules.includes('crm') && allowedModules.includes('projects') && <button className="stitch-onboarding-shortcut" disabled={busy || !!retry} onClick={() => void send('Onboard a customer')}>Onboard a customer <ArrowRight size={13} /></button>}</section>
      <div className="stitch-ai-layout"><section className="stitch-chat" aria-label="Business assistant conversation"><div className="stitch-chat-messages" role="log" aria-live="polite">
        {!messages.length && <div className="stitch-chat-welcome"><span><Sparkles size={25} /></span><h2>Let’s move your business forward.</h2><p>Choose a task above or ask a question about {companyName}. Changes are reviewed before they run.</p></div>}
        {messages.map(message => <article key={message.id} className={`stitch-message ${message.role}`}><span className="stitch-message-avatar">{message.role === 'assistant' ? <Bot size={17} /> : 'You'}</span><div><span className="stitch-message-author">{message.role === 'assistant' ? 'CipherSuite AI' : 'You'}</span><p>{message.text}</p>
          {!!message.response?.citations?.length && <div className="stitch-citations"><FileText size={14} /><span>Published company knowledge</span>{message.response.citations.map(citation => <span key={citation.id}>{citation.label}</span>)}</div>}
          {message === latest && message.response?.fields && (message.response.task ? <TaskForm key={`${current?.threadId}-${current?.revision}`} response={message.response} disabled={busy || !!retry} onReview={text => void send(text)} /> : <CustomerOnboardingForm key={`${current?.threadId}-${current?.revision}`} fields={message.response.fields} disabled={busy || !!retry} onReview={text => void send(text)} />)}
          {message.response?.task?.entity === 'invoices' && message.response.task.values.total_amount !== undefined && <div className="stitch-invoice-preview"><h3>Proposed invoice: {String(message.response.task.values.invoice_number)}</h3><p>{String(message.response.task.values.client_name)}</p><dl>{[['Net amount', 'net_amount'], ['Tax', 'tax_amount'], ['Total', 'total_amount']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{formatCurrency(Number(message.response!.task!.values[key]))}</dd></div>)}</dl><small>Due {String(message.response.task.values.due_date)} · {String(message.response.task.values.status)}</small></div>}
          {message === latest && message.response?.choices && <div className="stitch-message-choices">{message.response.choices.map(choice => <button className={`stitch-button ${choice.prompt === 'confirm' ? 'primary' : ''}`} key={choice.prompt} disabled={busy || !!retry} onClick={() => void send(choice.prompt)}>{choice.label}</button>)}</div>}
          {message.response?.receipt && <div className={`stitch-completion ${message.response.receipt.status === 'COMPLETED' ? '' : 'failed'}`}><div><CheckCircle2 size={18} /><strong>{message.response.receipt.status === 'COMPLETED' ? 'Completed' : message.response.receipt.status === 'ROLLED_BACK' ? 'Changes rolled back' : 'Task failed'}</strong><span>{new Date(message.response.receipt.timestamp).toLocaleString()}</span></div>{message.response.receipt.status === 'COMPLETED' && message.response.receipt.stepProofs.map(proof => <button key={proof.stepId} onClick={() => onOpenRecords?.(proof.moduleKey, proof.entityKey)}><FileText size={14} /> Open {proof.entityKey.replaceAll('_', ' ')} <ArrowRight size={13} /></button>)}<details><summary>View execution receipt</summary><ExecutionReceiptCard receipt={message.response.receipt} /></details></div>}
        </div></article>)}
        {busy && <div className="stitch-chat-working" role="status"><Sparkles size={15} /> {review ? 'Processing your reviewed changes…' : 'Working on your request…'}</div>}<div ref={bottom} /></div>
        {error && <div className="stitch-error" role="alert">{error}{retry && <button disabled={busy} onClick={() => void send(retry.prompt, retry.key, retry.context)}>Retry request</button>}<button disabled={busy} onClick={() => { setError(''); setRetry(undefined); }}>Dismiss</button></div>}
        <form className="stitch-chat-composer" onSubmit={submit}><label className="sr-only" htmlFor="assistant-question">Message your business assistant</label><textarea id="assistant-question" rows={2} maxLength={4000} placeholder="Ask a question or describe a task…" value={prompt} disabled={busy || !!retry} onChange={event => setPrompt(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (!busy && !retry) void send(prompt); } }} /><div><button type="button" onClick={() => setTab('documents')}><FileText size={15} /> Work with a document</button><span>Enter to send · Shift + Enter for a new line</span><button className="stitch-button primary" aria-label="Send message" disabled={busy || !!retry || !prompt.trim()}><Send size={15} /></button></div></form>
      </section>
      <aside className="stitch-context"><h2>Task context</h2><div className="stitch-context-body"><span className="stitch-caption">WORKSPACE</span><strong>{companyName}</strong><span className="stitch-caption">DEPARTMENT</span><strong>{task ? DEPARTMENT_NAMES[task.module] || task.module : 'Choose a task to get started'}</strong>{task?.values.client_name && <><span className="stitch-caption">CUSTOMER</span><strong>{task.values.client_name}</strong></>}{task && <><span className="stitch-caption">RECORD DETAILS</span><dl>{Object.entries(task.values).map(([key, value]) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{value}</dd></div>)}</dl></>}<span className="stitch-caption">EXECUTION PROGRESS</span><ol>{['Details collected', 'Review', 'Create', 'Complete'].map((label, index) => <li key={label} className={index < step ? 'done' : index === step ? 'current' : ''}><span>{index < step ? <Check size={12} /> : index + 1}</span>{label}</li>)}</ol>{failed && <p className="stitch-error">The task did not complete. Check the receipt for details.</p>}<p className="stitch-context-footnote"><CheckCircle2 size={15} /> Context and permissions are checked against your company workspace.</p></div></aside></div>
    </>}{settingsOpen && configuration && <AssistantSettings configuration={configuration} allowedModules={allowedModules} onSave={setConfiguration} onClose={() => setSettingsOpen(false)} />}
  </div>;
}
