import { AnalyticsSummary } from '../src/types/bizsuite';

function formatMoney(v: number | undefined): string {
  return `$${(v ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export function buildDeterministicBriefing(
  question: string,
  summary: AnalyticsSummary
): string {
  const q = question.toLowerCase();
  const { kpis } = summary;
  const lines: string[] = [];

  lines.push(`Summary for ${summary.companyName} (scoped to your ${summary.permittedModules.length} permitted modules):`);

  const wantsSales = q.includes('deal') || q.includes('sales') || q.includes('pipeline') || q.includes('crm') || q.includes('revenue');
  const wantsFinance = q.includes('invoice') || q.includes('finance') || q.includes('expense') || q.includes('overdue') || q.includes('cash');
  const wantsInventory = q.includes('stock') || q.includes('inventory') || q.includes('sku') || q.includes('reorder');
  const wantsHr = q.includes('hr') || q.includes('employee') || q.includes('hire') || q.includes('leave') || q.includes('recruit');
  const wantsSupport = q.includes('ticket') || q.includes('support') || q.includes('project') || q.includes('task');
  const general = !wantsSales && !wantsFinance && !wantsInventory && !wantsHr && !wantsSupport;

  if ((wantsSales || general) && summary.permittedModules.includes('crm')) {
    lines.push(
      `• CRM & Sales: ${kpis.openDealsCount ?? 0} open deals totaling ${formatMoney(kpis.pipelineValue)} in active pipeline, plus ${formatMoney(kpis.wonDealsValue)} closed Won.`
    );
  }

  if ((wantsFinance || general) && summary.permittedModules.includes('finance')) {
    lines.push(
      `• Finance & Accounting: ${formatMoney(kpis.invoicedTotal)} total invoiced (${kpis.overdueInvoicesCount ?? 0} overdue) and ${formatMoney(kpis.totalExpenses)} in recorded expenses.`
    );
  }

  if ((wantsInventory || general) && summary.permittedModules.includes('inventory')) {
    const lowNames = summary.lowStockItems.map((i) => `${i.sku} (${i.stock_qty}/${i.reorder_level})`).join(', ');
    lines.push(
      `• Inventory: ${kpis.productCount ?? 0} tracked SKUs; ${kpis.lowStockCount ?? 0} at or below reorder threshold${lowNames ? `: ${lowNames}` : ''}.`
    );
  }

  if ((wantsHr || general) && summary.permittedModules.includes('hr')) {
    lines.push(
      `• HR & Staffing: ${kpis.activeEmployees ?? 0} active employees with ${kpis.pendingLeaveRequests ?? 0} pending leave requests.`
    );
  }

  if ((wantsHr || general) && summary.permittedModules.includes('recruitment')) {
    lines.push(
      `• Recruitment: ${kpis.openPositionsCount ?? 0} open roles and ${kpis.activeCandidatesCount ?? 0} active candidates in pipeline.`
    );
  }

  if ((wantsSupport || general) && summary.permittedModules.includes('support')) {
    lines.push(`• Customer Support: ${kpis.openTicketsCount ?? 0} unresolved tickets requiring attention.`);
  }

  if ((wantsSupport || general) && summary.permittedModules.includes('projects')) {
    lines.push(
      `• Projects: ${kpis.activeProjectsCount ?? 0} active projects with ${kpis.openTasksCount ?? 0} open tasks.`
    );
  }

  if (lines.length === 1) {
    lines.push('No metrics match your current module permissions for that question.');
  }

  return lines.join('\n');
}

export async function answerExecutiveQuestion(
  question: string,
  summary: AnalyticsSummary
): Promise<{ answer: string; source: 'ai' | 'deterministic' }> {
  // Optional AI provider. Any OpenAI-compatible chat API works
  // (OpenAI, Groq, a local Ollama server, etc.). Without it, the
  // assistant answers from the live SQL summary instead.
  const baseUrl = process.env.AI_BASE_URL?.trim().replace(/\/+$/, '');
  const model = process.env.AI_MODEL?.trim();
  const apiKey = process.env.AI_API_KEY?.trim();

  if (!baseUrl || !model) {
    return {
      answer: buildDeterministicBriefing(question, summary),
      source: 'deterministic',
    };
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are the CipherSuite Executive Assistant. Answer concisely in plain factual prose or clean bullet lines (using •) without Markdown bold asterisks (**). Use ONLY the provided company summary numbers. Never invent metrics not present in the JSON. Keep answers under 140 words.',
          },
          {
            role: 'user',
            content: `Company Summary Metrics (JSON):\n${JSON.stringify(summary, null, 2)}\n\nExecutive Question: ${question}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`AI provider returned ${res.status}`);
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (text) {
      return { answer: text, source: 'ai' };
    }
  } catch (err) {
    console.warn('AI assistant fallback to deterministic summary:', (err as Error).message);
  }

  return {
    answer: buildDeterministicBriefing(question, summary),
    source: 'deterministic',
  };
}
