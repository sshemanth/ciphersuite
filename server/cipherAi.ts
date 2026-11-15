import { DatabaseSync } from 'node:sqlite';
import { ModuleKey, UserProfile } from '../src/types/bizsuite';
import { createId } from './db';
import { buildDeterministicBriefing } from './assistant';
import { getCompanyAnalytics } from './domainServices';

export interface CitationItem {
  id: string; // e.g. "CRM-DEAL-101"
  module: string;
  label: string;
  rawText: string;
}

export interface VerifiedClaim {
  claim: string;
  citation_id: string;
  exact_quote: string;
  is_verified: boolean;
}

export interface CipherAiResponse {
  answer: string;
  claims: VerifiedClaim[];
  model_used: string;
  route: 'local' | 'cloud' | 'deterministic';
  verification_passed: boolean;
  citations: Array<{ id: string; module: string; label: string }>;
}

export async function processZeroHallucinationQuery(
  db: DatabaseSync,
  user: UserProfile,
  companyId: string,
  prompt: string,
  options: { allowCloudAi?: boolean } = {}
): Promise<CipherAiResponse> {
  const allowedModules = user.allowedModules;

  // --- Step 1: Scoped Tenant & RBAC Multi-Table Retrieval ---
  const taggedRecords: Map<string, CitationItem> = new Map();
  const contextLines: string[] = [];

  // CRM Deals
  if (allowedModules.includes('crm')) {
    const deals = db
      .prepare('SELECT id, title, account_name, value, stage, owner_name, close_date FROM crm_deals WHERE company_id = ?')
      .all(companyId) as Array<Record<string, unknown>>;
    for (const d of deals) {
      const tag = `CRM-DEAL-${d.id}`;
      const text = `Title: "${d.title}", Account: "${d.account_name}", Value: $${Number(d.value).toLocaleString()}, Stage: "${d.stage}", Owner: "${d.owner_name}", CloseDate: "${d.close_date}"`;
      taggedRecords.set(tag, { id: tag, module: 'crm', label: String(d.title), rawText: text });
      contextLines.push(`[${tag}] ${text}`);
    }

    const comms = db
      .prepare('SELECT id, channel, direction, subject, sender, recipient, occurred_at FROM communications WHERE company_id = ? LIMIT 10')
      .all(companyId) as Array<Record<string, unknown>>;
    for (const c of comms) {
      const tag = `COMM-${c.id}`;
      const text = `Subject: "${c.subject}", Channel: "${c.channel}", Direction: "${c.direction}", Sender: "${c.sender}", Date: "${c.occurred_at}"`;
      taggedRecords.set(tag, { id: tag, module: 'crm', label: String(c.subject), rawText: text });
      contextLines.push(`[${tag}] ${text}`);
    }
  }

  // Finance Invoices
  if (allowedModules.includes('finance')) {
    const invoices = db
      .prepare('SELECT id, invoice_number, client_name, net_amount, tax_amount, total_amount, due_date, status FROM fin_invoices WHERE company_id = ?')
      .all(companyId) as Array<Record<string, unknown>>;
    for (const inv of invoices) {
      const tag = `FIN-INV-${inv.id}`;
      const text = `Invoice: "${inv.invoice_number}", Client: "${inv.client_name}", Total: $${Number(inv.total_amount).toLocaleString()}, Status: "${inv.status}", DueDate: "${inv.due_date}"`;
      taggedRecords.set(tag, { id: tag, module: 'finance', label: String(inv.invoice_number), rawText: text });
      contextLines.push(`[${tag}] ${text}`);
    }
  }

  // SOP & Knowledge Wiki (Floor 10 ground truth)
  if (allowedModules.includes('assistant') || allowedModules.includes('hr')) {
    const kdocs = db
      .prepare('SELECT id, department, title, markdown_body, updated_at FROM knowledge_docs WHERE company_id = ? AND is_published = 1')
      .all(companyId) as Array<Record<string, unknown>>;
    for (const doc of kdocs) {
      const tag = `SOP-DOC-${doc.id}`;
      const bodySnippet = String(doc.markdown_body).slice(0, 300).replace(/\n+/g, ' ');
      const text = `Title: "${doc.title}", Department: "${doc.department}", Policy: "${bodySnippet}"`;
      taggedRecords.set(tag, { id: tag, module: 'knowledge', label: String(doc.title), rawText: text });
      contextLines.push(`[${tag}] ${text}`);
    }
  }

  // Tactical Playbooks (Self-learned rules)
  const playbooks = db
    .prepare('SELECT id, module_name, rule_text, confidence_score FROM ai_playbooks WHERE company_id = ? AND status = \'approved\'')
    .all(companyId) as Array<Record<string, unknown>>;
  for (const pb of playbooks) {
    const tag = `PLAYBOOK-${pb.id}`;
    const text = `Module: "${pb.module_name}", Rule: "${pb.rule_text}", Confidence: ${pb.confidence_score}`;
    taggedRecords.set(tag, { id: tag, module: 'playbook', label: `Playbook: ${pb.module_name}`, rawText: text });
    contextLines.push(`[${tag}] ${text}`);
  }

  // Fallback if no context available or permitted
  if (contextLines.length === 0) {
    const summary = getCompanyAnalytics(db, companyId, allowedModules);
    const briefing = buildDeterministicBriefing(prompt, summary);
    return {
      answer: briefing,
      claims: [],
      model_used: 'deterministic-sql-engine',
      route: 'deterministic',
      verification_passed: true,
      citations: [],
    };
  }

  // --- Step 2: Dual-LLM Router Selection ---
  const deepseekApiKey = process.env.DEEPSEEK_API_KEY?.trim();
  const ollamaBaseUrl = process.env.OLLAMA_BASE_URL?.trim() || 'http://localhost:11434/v1';

  let selectedEndpoint = `${ollamaBaseUrl}/chat/completions`;
  let selectedModel = process.env.LOCAL_LLM_MODEL || 'qwen2.5:14b';
  let route: 'local' | 'cloud' = 'local';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  // Route B (Cloud DeepSeek) triggers ONLY if user explicitly opted in AND key is present
  if (options.allowCloudAi && deepseekApiKey) {
    selectedEndpoint = 'https://api.deepseek.com/v1/chat/completions';
    selectedModel = 'deepseek-chat';
    headers.Authorization = `Bearer ${deepseekApiKey}`;
    route = 'cloud';
  }

  // --- Step 3: Structured Prompt with Locked Verification Rules ---
  const systemInstruction = `You are the CipherSuite Zero-Hallucination AI Engine.
You must answer the user query relying ONLY on the database records provided in the context.
Every factual claim you state MUST be backed by an exact [TAG] from the context and an exact substring quotation.
Return strictly valid JSON adhering to this schema:
{
  "summary": "Concise factual answer in under 120 words",
  "claims": [
    {
      "claim": "Specific statement made in the summary",
      "citation_id": "Exact tag, e.g. CRM-DEAL-deal-1",
      "exact_quote": "Exact verbatim substring from that record"
    }
  ]
}
If no record answers the query, return: { "summary": "No verified records match your query.", "claims": [] }.`;

  const userContent = `Verified Database Records:\n${contextLines.slice(0, 40).join('\n')}\n\nUser Question: ${prompt}`;

  try {
    const res = await fetch(selectedEndpoint, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        model: selectedModel,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userContent },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Model returned ${res.status}`);
    }

    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const rawOutput = data.choices?.[0]?.message?.content?.trim();
    if (!rawOutput) throw new Error('Empty response from model');

    const parsed = JSON.parse(rawOutput) as {
      summary?: string;
      claims?: Array<{ claim?: string; citation_id?: string; exact_quote?: string }>;
    };

    // --- Step 4: Deterministic Backend Verifier ---
    const verifiedClaims: VerifiedClaim[] = [];
    let allValid = true;
    const validCitationTags = new Set<string>();

    for (const c of parsed.claims ?? []) {
      const tag = String(c.citation_id ?? '').trim().replace(/^\[|\]$/g, '');
      const quote = String(c.exact_quote ?? '').trim();
      const claimText = String(c.claim ?? '').trim();

      const record = taggedRecords.get(tag);
      const quoteMatched = record ? record.rawText.includes(quote) : false;

      if (record && quoteMatched) {
        verifiedClaims.push({
          claim: claimText,
          citation_id: tag,
          exact_quote: quote,
          is_verified: true,
        });
        validCitationTags.add(tag);
      } else {
        allValid = false;
        verifiedClaims.push({
          claim: claimText,
          citation_id: tag,
          exact_quote: quote,
          is_verified: false,
        });
      }
    }

    const citationSummary = Array.from(validCitationTags).map((t) => {
      const rec = taggedRecords.get(t)!;
      return { id: rec.id, module: rec.module, label: rec.label };
    });

    const responsePayload: CipherAiResponse = {
      answer: parsed.summary || 'Verified response generated.',
      claims: verifiedClaims,
      model_used: selectedModel,
      route,
      verification_passed: allValid,
      citations: citationSummary,
    };

    // Log to immutable ai_audit_citations
    db.prepare(`
      INSERT INTO ai_audit_citations (id, company_id, user_id, prompt, response_json, cited_record_ids, model_used, verification_passed, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      createId('cit'),
      companyId,
      user.id,
      prompt,
      JSON.stringify(responsePayload),
      JSON.stringify(Array.from(validCitationTags)),
      selectedModel,
      allValid ? 1 : 0,
      new Date().toISOString()
    );

    return responsePayload;
  } catch (err) {
    // Fail-Closed Fallback: return deterministic SQL metrics
    const summary = getCompanyAnalytics(db, companyId, allowedModules);
    const briefing = buildDeterministicBriefing(prompt, summary);

    return {
      answer: briefing,
      claims: [],
      model_used: 'deterministic-sql-fallback',
      route: 'deterministic',
      verification_passed: true,
      citations: [],
    };
  }
}
