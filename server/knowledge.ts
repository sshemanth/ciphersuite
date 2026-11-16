import type { DatabaseSync } from 'node:sqlite';
import type { ModuleKey, UserProfile } from '../src/types/bizsuite';

export interface KnowledgeDocument {
  id: string; department: string; title: string; markdown_body: string; updated_at: string;
}
const departmentModules: Record<string, ModuleKey> = {
  sales: 'crm', crm: 'crm', finance: 'finance', accounting: 'finance', inventory: 'inventory',
  hr: 'hr', 'human resources': 'hr', recruitment: 'recruitment', support: 'support',
  'customer support': 'support', engineering: 'projects', projects: 'projects',
};
export function visibleKnowledgeDocuments(db: DatabaseSync, user: UserProfile): KnowledgeDocument[] {
  if (!user.allowedModules.includes('assistant')) return [];
  const rows = db.prepare('SELECT id, department, title, markdown_body, updated_at FROM knowledge_docs WHERE company_id = ? AND is_published = 1')
    .all(user.companyId) as unknown as KnowledgeDocument[];
  return rows.filter(doc => {
    const department = doc.department.trim().toLowerCase();
    if (department === 'executive') return user.role === 'admin';
    if (['general', 'company', 'all'].includes(department)) return true;
    return !!departmentModules[department] && user.allowedModules.includes(departmentModules[department]);
  });
}

export function searchKnowledge(db: DatabaseSync, user: UserProfile, prompt: string) {
  const stop = new Set(['is','do','me','of','to','this','that','when','where','why','we','my','what','which','does','have','with','from','about','tell','show','find','search','our','the','and','for','are','how','can','you','please','knowledge','policy','policies','sop','sops']);
  const terms = [...new Set(prompt.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter(term => term.length > 1 && !stop.has(term));
  const matches = visibleKnowledgeDocuments(db,user).map(doc => {
    const title = doc.title.toLowerCase(); const body = doc.markdown_body.toLowerCase();
    const score = terms.reduce((n,term) => n + (title.includes(term) ? 3 : 0) + (body.includes(term) ? 1 : 0), 0);
    return { doc, score };
  }).filter(item => terms.length ? item.score > 0 : true)
    .sort((a,b) => b.score - a.score || b.doc.updated_at.localeCompare(a.doc.updated_at) || a.doc.id.localeCompare(b.doc.id)).slice(0,5);
  if (!matches.length) return { answer: 'I couldn’t find a matching published document in your permitted departments. Add or publish it in SOP & Knowledge Wiki, or try a more specific topic.', citations: [] };
  const answer = matches.map(({doc}) => {
    // Quote a relevant source passage rather than asking a model to invent a policy.
    const index = terms.map(term => doc.markdown_body.toLowerCase().indexOf(term)).filter(n => n >= 0).sort((a,b)=>a-b)[0] ?? 0;
    const start = Math.max(0,index - 100);
    const excerpt = doc.markdown_body.slice(start,start + 1200);
    return `${doc.title} [${doc.id}]\nDepartment: ${doc.department} · Updated: ${doc.updated_at}\nSource excerpt:\n${start ? '…' : ''}${excerpt}${start + excerpt.length < doc.markdown_body.length ? '…' : ''}`;
  }).join('\n\n');
  return { answer: `Published company knowledge\n\n${answer}\n\nThese are source excerpts. Review the full document for exceptions and context.`,
    citations: matches.map(({doc})=>({id:doc.id,label:doc.title})) };
}
