import { GoogleGenAI } from '@google/genai';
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
): Promise<{ answer: string; source: 'gemini' | 'deterministic' }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      answer: buildDeterministicBriefing(question, summary),
      source: 'deterministic',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Company Summary Metrics (JSON):\n${JSON.stringify(summary, null, 2)}\n\nExecutive Question: ${question}`,
      config: {
        systemInstruction:
          'You are the BizSuite Executive Assistant. Answer concisely in plain factual prose or clean bullet lines (using •) without Markdown bold asterisks (**). Use ONLY the provided company summary numbers. Never invent metrics not present in the JSON. Keep answers under 140 words.',
      },
    });

    const text = response.text?.trim();
    if (text) {
      return { answer: text, source: 'gemini' };
    }
  } catch (err) {
    console.warn('Gemini assistant fallback to deterministic summary:', (err as Error).message);
  }

  return {
    answer: buildDeterministicBriefing(question, summary),
    source: 'deterministic',
  };
}
