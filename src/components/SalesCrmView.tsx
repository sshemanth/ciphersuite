import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, Check, ChevronDown, Download, FileText, GripVertical, LayoutGrid, List, Mail, MessageSquare, Pencil, Phone, Plus, Search, Users, X } from 'lucide-react';
import type { ModuleKey, UserProfile } from '../types/bizsuite';
import { getModuleDefinition } from '../config/moduleRegistry';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency } from '../utils/format';
import { BizModuleView } from './BizModuleView';
import { BizRecordModal } from './BizRecordModal';
import { CommitmentsSection } from './CommitmentsSection';
import { FileeImportModal } from './FileeImportModal';
interface Deal { id: string; title: string; account_name: string; value: number; stage: string; owner_name: string; close_date: string; [key: string]: unknown; }
type Row = Record<string, unknown>;
const stages = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];
const definition = getModuleDefinition('crm')!.entities!.find(entity => entity.key === 'deals')!;
export function SalesCrmView({ user, initialEntityKey, onDataMutated }: { user: UserProfile; initialEntityKey?: string; onDataMutated: () => void }) {
  const [entity, setEntity] = useState(initialEntityKey || 'deals');
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [owner, setOwner] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [closeFilter, setCloseFilter] = useState('');
  const [layout, setLayout] = useState<'board' | 'list'>('board');
  const [selected, setSelected] = useState<Deal>();
  const [editing, setEditing] = useState<Deal | null>();
  const [importOpen, setImportOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('Overview');
  const [contacts, setContacts] = useState<Row[]>([]);
  const [activities, setActivities] = useState<Row[]>([]);
  const [relatedTasks, setRelatedTasks] = useState<Row[]>([]);
  const [relatedError, setRelatedError] = useState('');
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [activityType, setActivityType] = useState<'note' | 'call' | 'task'>('note');
  const [activityText, setActivityText] = useState('');
  const [activityDate, setActivityDate] = useState('');
  const [saving, setSaving] = useState(false);
  const mutation = useRef(false);
  const dragId = useRef<string | undefined>(undefined);
  const hasProjects = user.allowedModules.includes('projects');
  useEffect(() => { if (initialEntityKey) setEntity(initialEntityKey); }, [initialEntityKey]);
  useEffect(() => { let active = true; setLoading(true); setError(''); apiRequest<{rows: Deal[]}>('/api/modules/crm/deals').then(result => { if (active) { setDeals(result.rows); setSelected(old => old ? result.rows.find(deal => deal.id === old.id) : undefined); } }).catch(cause => { if (active) setError((cause as Error).message); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [attempt]);
  useEffect(() => {
    if (!selected) return;
    let active = true; setRelatedError(''); setRelatedLoading(true); setContacts([]); setActivities([]); setRelatedTasks([]);
    const requests = [apiRequest<{rows: Row[]}>(`/api/modules/crm/contacts?q=${encodeURIComponent(selected.account_name)}`).then(result => { if (active) setContacts(result.rows.filter(row => row.account_name === selected.account_name)); }), apiRequest<{rows: Row[]}>(`/api/modules/crm/communications?q=${encodeURIComponent(`[Deal ${selected.id}]`)}`).then(result => { if (active) setActivities(result.rows.filter(row => String(row.subject).startsWith(`[Deal ${selected.id}]`))); })];
    if (hasProjects) requests.push(apiRequest<{rows: Row[]}>(`/api/modules/projects/tasks?q=${encodeURIComponent(`[Deal ${selected.id}]`)}`).then(result => { if (active) setRelatedTasks(result.rows.filter(row => String(row.title).startsWith(`[Deal ${selected.id}]`))); }));
    void Promise.allSettled(requests).then(results => { if (active) { setRelatedError(results.flatMap(result => result.status === 'rejected' ? [(result.reason as Error).message] : []).join(' ')); setRelatedLoading(false); } });
    return () => { active = false; };
  }, [selected?.id, selected?.account_name, hasProjects, attempt]);
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setSelected(undefined); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, []);
  const reload = () => { setAttempt(value => value + 1); onDataMutated(); };
  const saveDeal = async (values: Row, id?: string) => { await apiRequest(`/api/modules/crm/deals${id ? `/${encodeURIComponent(id)}` : ''}`, {method: id ? 'PUT' : 'POST', body: JSON.stringify(values)}); setEditing(undefined); setNotice(id ? 'Deal updated.' : 'Deal created.'); reload(); };
  const move = async (deal: Deal, stage: string) => {
    if (mutation.current || deal.stage === stage) return;
    mutation.current = true; setSaving(true); setError('');
    try { await saveDeal(Object.fromEntries(definition.fields.map(field => [field.key, field.key === 'stage' ? stage : deal[field.key]])), deal.id); setNotice(`Moved “${deal.title}” to ${stage}.`); } catch (cause) { setError((cause as Error).message); } finally { mutation.current = false; setSaving(false); }
  };
  const addActivity = async (event: FormEvent) => {
    event.preventDefault(); if (!selected || mutation.current || !activityText.trim()) return;
    mutation.current = true; setSaving(true); setRelatedError('');
    try {
      if (activityType === 'task') await apiRequest('/api/modules/projects/tasks', {method: 'POST', body: JSON.stringify({title: `[Deal ${selected.id}] ${activityText}`, project_name: `Sales · ${selected.account_name}`, assignee_name: selected.owner_name, priority: 'standard', due_date: activityDate, status: 'todo'})});
      else await apiRequest('/api/modules/crm/communications', {method: 'POST', body: JSON.stringify({subject: `[Deal ${selected.id}] ${activityType === 'call' ? 'Call log' : 'Note'}`, channel: activityType === 'call' ? 'call' : 'meeting', direction: 'outbound', sender: user.email, recipient: String(contacts[0]?.email || selected.account_name), body: activityText.trim(), occurred_at: new Date().toISOString()})});
      setActivityText(''); setActivityDate(''); setNotice(activityType === 'task' ? 'Follow-up task scheduled.' : 'Activity saved.'); reload();
    } catch (cause) { setRelatedError((cause as Error).message); } finally { mutation.current = false; setSaving(false); }
  };
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const openDeals = deals.filter(deal => !['Won', 'Lost'].includes(deal.stage));
  const matchesDate = (deal: Deal) => !closeFilter || closeFilter === 'month' && deal.close_date.slice(0, 7) === month || closeFilter === 'overdue' && deal.close_date < today && !['Won', 'Lost'].includes(deal.stage);
  const visible = deals.filter(deal => (!owner || deal.owner_name === owner) && (!stageFilter || deal.stage === stageFilter) && matchesDate(deal) && [deal.title, deal.account_name, deal.owner_name].some(value => value.toLowerCase().includes(query.toLowerCase())));
  const select = (deal: Deal) => { setSelected(deal); setTab('Overview'); setActivityText(''); setActivityDate(''); };
  const owners = Array.from(new Set(deals.map(deal => deal.owner_name))).sort();
  return <div className="stitch-page stitch-sales">
    <header className="stitch-page-header"><div><h1>Sales &amp; CRM</h1><p>Build relationships. Keep every opportunity moving.</p></div><div className="stitch-header-actions"><button className="stitch-button" onClick={() => setImportOpen(true)}><Download size={15} /> Import</button><button className="stitch-button primary" onClick={() => setEditing(null)}><Plus size={15} /> Add deal</button></div></header>
    <div className="stitch-tabs" role="tablist" aria-label="Sales CRM sections">{[['deals', 'Deals'], ['commitments', 'Commitments'], ['contacts', 'Contacts'], ['communications', 'Communications']].map(([key, label]) => <button key={key} role="tab" aria-selected={entity === key} onClick={() => { setEntity(key); setSelected(undefined); }}>{label}</button>)}</div>
    {entity !== 'deals' ? (entity === 'commitments' ? <CommitmentsSection companyId={user.companyId} userRole={user.role} onMutated={reload} /> : <BizModuleView key={entity} moduleKey="crm" userRole={user.role} companyName="" initialEntityKey={entity} onDataMutated={onDataMutated} />) : <>
      <div className="stitch-sales-summary">{[['Open pipeline', formatCurrency(openDeals.reduce((sum, deal) => sum + deal.value, 0))], ['Open deals', openDeals.length], ['Won revenue', formatCurrency(deals.filter(deal => deal.stage === 'Won').reduce((sum, deal) => sum + deal.value, 0))], ['Closing this month', openDeals.filter(deal => deal.close_date.startsWith(month)).length]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{loading ? '—' : value}</strong></div>)}</div>
      <div className="stitch-sales-toolbar"><label className="stitch-search"><Search size={15} /><input aria-label="Search deals" placeholder="Search deals…" value={query} onChange={event => setQuery(event.target.value)} /></label><label><span className="sr-only">Deal owner</span><select aria-label="Deal owner" value={owner} onChange={event => setOwner(event.target.value)}><option value="">All owners</option>{owners.map(name => <option key={name}>{name}</option>)}</select></label><label><span className="sr-only">Expected close date</span><select aria-label="Expected close date" value={closeFilter} onChange={event => setCloseFilter(event.target.value)}><option value="">Any close date</option><option value="month">Closing this month</option><option value="overdue">Overdue close date</option></select></label><label><span className="sr-only">Deal stage</span><select aria-label="Deal stage" value={stageFilter} onChange={event => setStageFilter(event.target.value)}><option value="">All stages</option>{stages.map(stage => <option key={stage}>{stage}</option>)}</select></label>{(query || owner || closeFilter || stageFilter) && <button className="stitch-clear-filters" onClick={() => { setQuery(''); setOwner(''); setCloseFilter(''); setStageFilter(''); }}>Clear filters</button>}<div className="stitch-segment" role="group" aria-label="Pipeline layout"><button aria-label="Board view" aria-pressed={layout === 'board'} onClick={() => setLayout('board')}><LayoutGrid size={15} /></button><button aria-label="List view" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><List size={15} /></button></div></div>
      {error && <div className="stitch-error" role="alert">{error}<button onClick={() => setAttempt(value => value + 1)}>Retry loading</button></div>}{notice && <div className="stitch-notice" role="status">{notice}<button aria-label="Dismiss notice" onClick={() => setNotice('')}><X size={14} /></button></div>}
      <div className={`stitch-sales-layout ${selected ? 'has-detail' : ''}`}><section className="stitch-sales-board-wrap" aria-label="Deals pipeline" aria-busy={loading}>
        {loading ? <div className="stitch-empty">Loading your pipeline…</div> : layout === 'board' ? <div className="stitch-deal-board">{stages.filter(stage => !stageFilter || stage === stageFilter).map(stage => { const rows = visible.filter(deal => deal.stage === stage); return <section key={stage} className={`stitch-deal-column stage-${stage.toLowerCase()}`} aria-label={`${stage} deals`} onDragOver={event => { if (!saving) event.preventDefault(); }} onDrop={event => { event.preventDefault(); const deal = deals.find(item => item.id === dragId.current); dragId.current = undefined; if (deal) void move(deal, stage); }}><header><i /><h2>{stage}</h2><span>{rows.length}</span></header><div className="stitch-column-total">{formatCurrency(rows.reduce((sum, deal) => sum + deal.value, 0))}</div>{rows.map(deal => <button key={deal.id} type="button" className={`stitch-deal ${selected?.id === deal.id ? 'selected' : ''}`} draggable={!saving} onDragStart={event => { dragId.current = deal.id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', deal.id); }} onDragEnd={() => { dragId.current = undefined; }} onClick={() => select(deal)} aria-label={`Open deal ${deal.title}`}><div><span>{deal.account_name}</span><GripVertical size={13} /></div><strong>{deal.title}</strong><b>{formatCurrency(deal.value)}</b><div className="stitch-deal-owner"><span>{deal.owner_name.split(' ').map(part => part[0]).join('').slice(0, 2)}</span><small>{deal.owner_name}</small></div><div className={`stitch-deal-close ${deal.close_date < today && !['Won', 'Lost'].includes(deal.stage) ? 'overdue' : ''}`}><CalendarDays size={12} /> {deal.close_date}</div></button>)}{!rows.length && <div className="stitch-column-empty">{query || owner || closeFilter ? 'No matching deals' : 'No deals in this stage'}</div>}</section>; })}</div> : <div className="stitch-deal-table"><table><thead><tr>{['Deal', 'Account', 'Value', 'Stage', 'Owner', 'Close date'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(deal => <tr key={deal.id}><td><button onClick={() => select(deal)}>{deal.title}</button></td><td>{deal.account_name}</td><td>{formatCurrency(deal.value)}</td><td>{deal.stage}</td><td>{deal.owner_name}</td><td>{deal.close_date}</td></tr>)}</tbody></table>{!visible.length && <div className="stitch-empty">No deals match your filters.</div>}</div>}
      </section>
      {selected && <aside className="stitch-deal-detail" aria-label="Selected deal details"><header><span>DEAL DETAILS</span><button aria-label="Close deal details" onClick={() => setSelected(undefined)}><X size={18} /></button></header><div className="stitch-deal-detail-title"><h2>{selected.title}</h2><p>{selected.account_name}</p><div><strong>{formatCurrency(selected.value)}</strong><span>{selected.stage}</span></div></div><div className="stitch-deal-quick-actions"><button onClick={() => { setTab('Notes'); setActivityType('note'); }}><MessageSquare size={15} /> Add note</button><button onClick={() => { setTab('Activities'); setActivityType('call'); }}><Phone size={15} /> Log call</button>{hasProjects && <button onClick={() => { setTab('Activities'); setActivityType('task'); }}><CalendarDays size={15} /> Schedule task</button>}<button onClick={() => setEditing(selected)}><Pencil size={15} /> Edit</button></div><div className="stitch-tabs" role="tablist" aria-label="Deal detail sections">{['Overview', 'Commitments', 'Activities', 'Notes', 'Related'].map(name => <button key={name} role="tab" aria-selected={tab === name} onClick={() => { setTab(name); if (name === 'Notes') setActivityType('note'); }}>{name}</button>)}</div><div className="stitch-detail-body">{relatedError && <div className="stitch-error" role="alert">{relatedError}</div>}{relatedLoading && <p className="stitch-caption">Loading related records…</p>}
        {tab === 'Overview' && <><dl className="stitch-deal-attributes"><div><dt>Deal owner</dt><dd>{selected.owner_name}</dd></div><div><dt>Expected close date</dt><dd>{selected.close_date}</dd></div></dl><h3>Contact details</h3>{contacts.length ? contacts.map(contact => <div className="stitch-related-contact" key={String(contact.id)}><Users size={16} /><div><strong>{String(contact.full_name)}</strong><a href={`mailto:${contact.email}`}>{String(contact.email)}</a>{!!contact.phone && <span>{String(contact.phone)}</span>}</div></div>) : <p className="stitch-caption">No contacts are linked to this account.</p>}<h3>Upcoming follow-ups</h3>{relatedTasks.filter(row => row.status !== 'done').map(row => <div className="stitch-related-task" key={String(row.id)}><CalendarDays size={14} /><div><strong>{String(row.title).replace(`[Deal ${selected.id}] `, '')}</strong><span>{String(row.due_date)} · {String(row.assignee_name)}</span></div></div>)}{!relatedTasks.some(row => row.status !== 'done') && <p className="stitch-caption">No follow-ups scheduled.</p>}</>}
        {tab === 'Commitments' && <CommitmentsSection companyId={user.companyId} accountName={selected.account_name} dealId={selected.id} userRole={user.role} onMutated={reload} />}
        {(tab === 'Activities' || tab === 'Notes') && <form className="stitch-activity-form" onSubmit={addActivity}><label>{tab === 'Notes' ? 'New note' : 'Activity type'}{tab !== 'Notes' && <select value={activityType} onChange={event => setActivityType(event.target.value as typeof activityType)}><option value="note">Note</option><option value="call">Call log</option>{hasProjects && <option value="task">Follow-up task</option>}</select>}</label><label><span>{activityType === 'task' && tab !== 'Notes' ? 'Task title' : 'Details'}</span><textarea required maxLength={2000} value={activityText} onChange={event => setActivityText(event.target.value)} /></label>{activityType === 'task' && <label>Due date<input type="date" required value={activityDate} onChange={event => setActivityDate(event.target.value)} /></label>}<button className="stitch-button primary" disabled={saving}>Save {activityType === 'task' ? 'task' : activityType === 'call' ? 'call log' : 'note'}</button></form>}
        {tab !== 'Related' && tab !== 'Commitments' && <><h3>{tab === 'Notes' ? 'Saved notes' : 'Recent activity'}</h3><div className="stitch-activity-timeline">{activities.filter(row => tab !== 'Notes' || String(row.subject).endsWith('Note')).sort((a, b) => String(b.occurred_at).localeCompare(String(a.occurred_at))).map(row => <article key={String(row.id)}><i /><div><strong>{String(row.subject).replace(`[Deal ${selected.id}] `, '')}</strong><p>{String(row.body)}</p><small>{new Date(String(row.occurred_at)).toLocaleString()}</small></div></article>)}{!activities.length && <p className="stitch-caption">No activity has been logged for this deal.</p>}</div></>}
        {tab === 'Related' && <><h3>Account contacts</h3>{contacts.map(row => <p key={String(row.id)} className="stitch-related-row"><Users size={15} /> {String(row.full_name)} · {String(row.email)}</p>)}<h3>Follow-up tasks</h3>{relatedTasks.map(row => <p key={String(row.id)} className="stitch-related-row"><FileText size={15} />{String(row.title).replace(`[Deal ${selected.id}] `, '')} · {String(row.status)}</p>)}{!contacts.length && !relatedTasks.length && <p className="stitch-caption">No related records yet.</p>}</>}
      </div><footer><label>Move deal to<select aria-label="Move selected deal to stage" disabled={saving} value={selected.stage} onChange={event => void move(selected, event.target.value)}>{stages.map(stage => <option key={stage}>{stage}</option>)}</select></label></footer></aside>}
      </div>
    </>}
    <BizRecordModal open={editing !== undefined} entity={definition} initialRecord={editing || null} onClose={() => setEditing(undefined)} onSave={saveDeal} />
    <FileeImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} moduleKey="crm" entityKey="deals" entityLabel="Deals" onImported={reload} />
  </div>;
}
