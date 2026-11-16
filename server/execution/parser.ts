import { ModuleKey } from '../../src/types/bizsuite';
import { ExecutionPlan, ExecutionStep, StepAction } from '../../src/types/execution';
import { createId } from '../db';

/**
 * Resolves dynamic variable references in an execution step from previous step outputs.
 * Supports patterns like `$step-1.output.id` or `$stepId.output.fieldname`.
 */
export function resolveReferences<T>(
  target: T,
  stepOutputs: Map<string, Record<string, unknown>>
): T {
  if (target === null || target === undefined) {
    return target;
  }

  if (typeof target === 'string') {
    // Exact match: "$step-1.output.id"
    const exactMatch = /^\$([a-zA-Z0-9_-]+)\.output\.([a-zA-Z0-9_]+)$/.exec(target);
    if (exactMatch) {
      const [, stepId, field] = exactMatch;
      const stepOutput = stepOutputs.get(stepId);
      if (stepOutput && Object.prototype.hasOwnProperty.call(stepOutput, field)) {
        return stepOutput[field] as unknown as T;
      }
      return target;
    }

    // In-string interpolation: "... $step-1.output.id ..."
    return target.replace(
      /\$([a-zA-Z0-9_-]+)\.output\.([a-zA-Z0-9_]+)/g,
      (match, stepId, field) => {
        const stepOutput = stepOutputs.get(stepId);
        if (stepOutput && Object.prototype.hasOwnProperty.call(stepOutput, field)) {
          return String(stepOutput[field]);
        }
        return match;
      }
    ) as unknown as T;
  }

  if (Array.isArray(target)) {
    return target.map((item) => resolveReferences(item, stepOutputs)) as unknown as T;
  }

  if (typeof target === 'object') {
    const resolvedObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(target as Record<string, unknown>)) {
      resolvedObj[key] = resolveReferences(val, stepOutputs);
    }
    return resolvedObj as unknown as T;
  }

  return target;
}

/**
 * Resolves references for a single ExecutionStep prior to execution.
 */
export function resolveStep(
  step: ExecutionStep,
  stepOutputs: Map<string, Record<string, unknown>>
): ExecutionStep {
  return {
    ...step,
    targetId: step.targetId ? resolveReferences(step.targetId, stepOutputs) : undefined,
    payload: resolveReferences(step.payload, stepOutputs),
  };
}

/**
 * Validates DAG acyclicity and produces a stable execution-ordered list of steps using Kahn's algorithm.
 * Tie-breaking preserves the original step declaration order.
 */
export function topologicalSort(steps: ExecutionStep[]): ExecutionStep[] {
  const stepMap = new Map<string, ExecutionStep>();
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  const stepIndices = new Map<string, number>();

  steps.forEach((step, idx) => {
    stepMap.set(step.stepId, step);
    inDegree.set(step.stepId, 0);
    adj.set(step.stepId, []);
    stepIndices.set(step.stepId, idx);
  });

  for (const step of steps) {
    const deps = step.dependsOn ?? [];
    for (const dep of deps) {
      if (!stepMap.has(dep)) {
        throw new Error(`Step ${step.stepId} depends on unknown step ${dep}`);
      }
      adj.get(dep)!.push(step.stepId);
      inDegree.set(step.stepId, (inDegree.get(step.stepId) ?? 0) + 1);
    }
  }

  const available: string[] = [];
  for (const step of steps) {
    if ((inDegree.get(step.stepId) ?? 0) === 0) {
      available.push(step.stepId);
    }
  }

  const order: ExecutionStep[] = [];
  while (available.length > 0) {
    available.sort((a, b) => (stepIndices.get(a) ?? 0) - (stepIndices.get(b) ?? 0));
    const current = available.shift()!;
    order.push(stepMap.get(current)!);

    for (const neighbor of adj.get(current)!) {
      const newDeg = (inDegree.get(neighbor) ?? 1) - 1;
      inDegree.set(neighbor, newDeg);
      if (newDeg === 0) {
        available.push(neighbor);
      }
    }
  }

  if (order.length !== steps.length) {
    throw new Error('Cyclic dependency detected in execution plan steps');
  }

  return order;
}

/**
 * Splits a compound operational prompt into distinct clauses.
 */
function splitPromptClauses(prompt: string): string[] {
  // Strip leading operational prefixes
  const normalized = prompt.trim().replace(/^(?:execute:\s*|run:\s*|\/execute\s*|\/run\s*)/i, '').trim();

  // If prompt has "Hire candidate X and provision employee record", preserve as a unified pair or special pattern
  // Split on semicolons or newlines
  const primarySegments = normalized.split(/[;\n]+/);
  const clauses: string[] = [];

  for (const seg of primarySegments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;

    // Split on ", and " or " and then " or " then "
    // But be careful: don't split "Hire candidate X and provision employee record" into broken fragments
    if (/(?:mark\s+)?hire(?:\s+candidate)?\s+.+?\s+and\s+provision/i.test(trimmed)) {
      clauses.push(trimmed);
      continue;
    }

    // Split clauses by ", and ", " and then ", " then ", or " and " / comma followed by command verbs
    const subClauses = trimmed.split(
      /(?:,\s*and\s+(?:then\s+)?|\s+and\s+then\s+|\s+then\s+|(?:\s+and\s+|,\s*)(?=(?:create|add|deduct|remove|hire|provision|update|delete|notify|issue|generate|close|receive)\b))/i
    );

    for (const sub of subClauses) {
      const cleanSub = sub.replace(/^and\s+/i, '').trim();
      if (cleanSub) {
        clauses.push(cleanSub);
      }
    }
  }

  return clauses;
}

/**
 * Parses natural language operational commands into typed ExecutionSteps.
 * Operates strictly with semantic air-gap: no database access, deterministic parsing.
 */
export function parseIntent(
  prompt: string,
  options: {
    userId: string;
    idempotencyKey?: string;
  }
): ExecutionPlan {
  const clauses = splitPromptClauses(prompt);
  const steps: ExecutionStep[] = [];
  let stepIndex = 1;

  for (const clause of clauses) {
    const text = clause.trim();
    if (!text) continue;

    // Special scenario: "Hire candidate <name> and provision employee record"
    const hireProvisionMatch = /^(?:mark\s+)?hire(?:\s+candidate)?\s+([A-Za-z0-9_\-\s]+?)(?:\s+as\s+hired)?(?:\s+and\s+provision\s+(?:an?\s+)?(?:[a-zA-Z]+\s+)?employee\s+record)?$/i.exec(
      text
    );
    if (hireProvisionMatch) {
      const candidateIdentifier = hireProvisionMatch[1].trim();
      const hireStepId = `step-${stepIndex++}`;
      steps.push({
        stepId: hireStepId,
        moduleKey: 'recruitment',
        entityKey: 'candidates',
        action: 'update',
        targetId: candidateIdentifier,
        payload: {
          stage: 'Hired',
        },
        description: `Hire candidate ${candidateIdentifier}`,
      });

      // Step 2: Provision HR employee record
      const provStepId = `step-${stepIndex++}`;
      steps.push({
        stepId: provStepId,
        moduleKey: 'hr',
        entityKey: 'employees',
        action: 'create',
        dependsOn: [hireStepId],
        payload: {
          full_name: `$${hireStepId}.output.full_name`,
          email: `$${hireStepId}.output.email`,
          role_title: `$${hireStepId}.output.opening_title`,
          department_name: `$${hireStepId}.output.department_name`,
          status: 'active',
          salary: 145000,
          hired_date: new Date().toISOString().slice(0, 10),
        },
        description: `Provision HR employee record for candidate`,
      });
      continue;
    }

    // 1. CRM: Create/Close Deal
    // e.g. "Create a deal", "Create deal Acme Corp for $50,000" or "Close deal Acme Corp as Won for $25,000"
    const dealPattern = /^(?:create|close|win|add)\s+(?:(?:a|an|the|new)\s+)*deal(?:\s+(?:named|for|called)?\s*(.*?))?$/i.exec(text);
    if (dealPattern) {
      let rem = (dealPattern[1] || '').trim();
      let stage: 'Qualified' | 'Won' = 'Qualified';
      if (/\s+as\s+won\b/i.test(rem)) {
        stage = 'Won';
        rem = rem.replace(/\s+as\s+won\b/i, '').trim();
      } else if (/\s+as\s+qualified\b/i.test(rem)) {
        rem = rem.replace(/\s+as\s+qualified\b/i, '').trim();
      }

      let value = 50000;
      const valueMatch = /\s+for\s+\$?([\d,]+(?:\.\d+)?)\b/i.exec(rem);
      if (valueMatch) {
        value = Number(valueMatch[1].replace(/,/g, ''));
        rem = rem.slice(0, valueMatch.index) + rem.slice(valueMatch.index + valueMatch[0].length);
      }

      let accountName = '';
      const accountMatch = /\s+for\s+(?:account\s+)?(.+?)$/i.exec(rem);
      if (accountMatch) {
        accountName = accountMatch[1].trim();
        rem = rem.slice(0, accountMatch.index);
      }

      const title = rem.trim() || 'New Enterprise Opportunity';
      accountName = accountName || title;

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'crm',
        entityKey: 'deals',
        action: 'create',
        payload: {
          title,
          account_name: accountName,
          value,
          stage,
          owner_name: 'Sales Team',
          close_date: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
        },
        description: `Create deal "${title}" for ${accountName} ($${value.toLocaleString()})`,
      });
      continue;
    }

    // 2. CRM: Create Contact
    // e.g. "Create contact Jane Doe for Acme Corp with email jane@acme.com" or "Add a contact"
    const createContactMatch = /^(?:create|add)\s+(?:(?:a|an|the|new)\s+)*contact(?:\s+(?:named|called|for)?\s*(.*?))?$/i.exec(
      text
    );
    if (createContactMatch) {
      let rem = (createContactMatch[1] || '').trim();
      let account = 'General Account';
      let email = '';
      let phone = '';

      const phoneMatch = /with\s+phone\s+(.+)$/i.exec(rem);
      if (phoneMatch) {
        phone = phoneMatch[1].trim();
        rem = rem.slice(0, phoneMatch.index).trim();
      }
      const emailMatch = /with\s+email\s+(\S+@\S+)/i.exec(rem);
      if (emailMatch) {
        email = emailMatch[1].trim();
        rem = rem.slice(0, emailMatch.index).trim();
      }
      const forMatch = /for\s+(.+)$/i.exec(rem);
      if (forMatch) {
        account = forMatch[1].trim();
        rem = rem.slice(0, forMatch.index).trim();
      }

      const name = rem || 'New Contact';
      email = email || `${name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '') || 'contact'}@example.com`;

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'crm',
        entityKey: 'contacts',
        action: 'create',
        payload: {
          full_name: name,
          account_name: account,
          email,
          phone,
          owner_name: 'Sales Team',
        },
        description: `Create contact ${name} for ${account}`,
      });
      continue;
    }

    // 3. Finance: Create Invoice
    // e.g. "Create invoice for Acme Corp", "Create an invoice", or "issue initial invoice"
    const createInvoiceMatch = /^(?:create|issue|generate|add)\s+(?:(?:a|an|the|new|initial)\s+)*invoice(?:\s+(?:for|to)\s*(.*?))?$/i.exec(
      text
    );
    if (createInvoiceMatch) {
      let rem = (createInvoiceMatch[1] || '').trim();
      let clientName = '';
      let netAmount = 0;

      const forMatch = /for\s+\$?([\d,]+(?:\.\d+)?)$/i.exec(rem);
      if (forMatch) {
        netAmount = Number(forMatch[1].replace(/,/g, ''));
        rem = rem.slice(0, forMatch.index).trim();
      }
      clientName = rem;

      // Check if preceding step was a deal creation
      const priorDealStep = steps.find(
        (s) => s.moduleKey === 'crm' && s.entityKey === 'deals' && s.action === 'create'
      );
      if (!clientName && priorDealStep) {
        clientName = (priorDealStep.payload.account_name as string) || (priorDealStep.payload.title as string);
      }
      clientName = clientName || 'Client';

      if (!netAmount) {
        netAmount = Number(priorDealStep?.payload.value || 50000);
      }

      const invNumHash = (options.idempotencyKey || clientName).slice(-6).toUpperCase();
      const invNum = `INV-${invNumHash}`;
      const dueDate = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
      const dependsOn = priorDealStep ? [priorDealStep.stepId] : undefined;

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'finance',
        entityKey: 'invoices',
        action: 'create',
        dependsOn,
        payload: {
          invoice_number: invNum,
          client_name: clientName,
          net_amount: netAmount,
          tax_rate_pct: 8,
          due_date: dueDate,
          status: 'sent',
        },
        description: `Create invoice ${invNum} for ${clientName} ($${netAmount.toLocaleString()})`,
      });
      continue;
    }

    // 4. Finance: Create Expense
    // e.g. "Create expense Office Supplies for $450 in Operations"
    const createExpenseMatch = /^(?:create|log|add|record)\s+(?:(?:a|an|the|new)\s+)*expense(?:\s+(?:for|named|called)?\s*(.*?))?$/i.exec(
      text
    );
    if (createExpenseMatch) {
      let rem = (createExpenseMatch[1] || '').trim();
      let amount = 500;
      let category = 'General Operations';

      const inMatch = /in\s+(.+)$/i.exec(rem);
      if (inMatch) {
        category = inMatch[1].trim();
        rem = rem.slice(0, inMatch.index).trim();
      }
      const forMatch = /for\s+\$?([\d,]+(?:\.\d+)?)/i.exec(rem);
      if (forMatch) {
        amount = Number(forMatch[1].replace(/,/g, ''));
        rem = rem.replace(forMatch[0], '').trim();
      }

      const description = rem || 'Operational Expense';

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'finance',
        entityKey: 'expenses',
        action: 'create',
        payload: {
          description,
          amount,
          category,
          expense_date: new Date().toISOString().slice(0, 10),
          status: 'pending',
        },
        description: `Create expense "${description}" for $${amount.toLocaleString()} in ${category}`,
      });
      continue;
    }

    // 5. Inventory: Stock Movement (Deduct / Add)
    // e.g. "Deduct 5 units of SKU-WIDGET-01", "Receive 50 units of SKU-HW-BLADE-900"
    const stockMovementMatch = /^(deduct|remove|add|receive|restock)\s+(\d+)\s+units\s+of\s+(.+?)(?:\s+and\s+check.*)?$/i.exec(
      text
    );
    if (stockMovementMatch) {
      const op = stockMovementMatch[1].toLowerCase();
      const qty = parseInt(stockMovementMatch[2], 10);
      const sku = stockMovementMatch[3].trim().toUpperCase();
      const isDeduct = op === 'deduct' || op === 'remove';
      const deltaQty = isDeduct ? -qty : qty;
      const reason = `Autonomous AI ${isDeduct ? 'deduction' : 'restock'} of ${qty} units`;

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'inventory',
        entityKey: 'movements',
        action: 'stock_movement',
        payload: {
          product_sku: sku,
          delta_qty: deltaQty,
          reason,
        },
        description: `${isDeduct ? 'Deduct' : 'Add'} ${qty} units of ${sku}`,
      });
      continue;
    }

    // 6. Inventory: Create Product
    // e.g. "Add a product in inventory", "Create product Widget Pro with sku SKU-WIDGET-PRO and price 120"
    const createProductMatch = /^(?:create|add|register)\s+(?:(?:a|an|the|new)\s+)*product(?:\s+(?:in|to)\s+inventory)?(?:\s*(?:named|called|with)?\s*(.*?))?$/i.exec(text);
    if (createProductMatch) {
      let rem = (createProductMatch[1] || '').trim();
      rem = rem.replace(/^(?:in|to)\s+inventory\b/i, '').replace(/\s+(?:in|to)\s+inventory$/i, '').trim();
      let sku = '';
      let unitPrice = 99.0;
      const priceMatch = /(?:price|for)\s+\$?([\d,]+(?:\.\d+)?)/i.exec(rem);
      if (priceMatch) {
        unitPrice = Number(priceMatch[1].replace(/,/g, ''));
        rem = rem.replace(priceMatch[0], '').trim();
      }
      const skuMatch = /sku\s+([A-Za-z0-9_\-]+)/i.exec(rem);
      if (skuMatch) {
        sku = skuMatch[1].trim().toUpperCase();
        rem = rem.replace(skuMatch[0], '').trim();
      }
      rem = rem.replace(/\s*with\s*$/i, '').trim();
      const name = rem || 'Standard Inventory Product';
      if (!sku) {
        const slug = name.replace(/[^a-zA-Z0-9]/g, '-').toUpperCase().slice(0, 10).replace(/^-+|-+$/g, '');
        const randomSuffix = Math.floor(100 + Math.random() * 900);
        sku = `SKU-${slug || 'ITEM'}-${randomSuffix}`;
      }

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'inventory',
        entityKey: 'products',
        action: 'create',
        payload: {
          sku,
          name,
          category: 'Standard Equipment',
          stock_qty: 0,
          reorder_level: 10,
          unit_price: unitPrice,
        },
        description: `Create inventory product ${sku} (${name})`,
      });
      continue;
    }

    // 7. HR: Create Department
    // e.g. "Create department Marketing with lead Jane Doe and budget 50000" or "Add a department"
    const createDeptMatch = /^(?:create|add)\s+(?:(?:a|an|the|new)\s+)*department(?:\s+(?:named|called)?\s*(.*?))?$/i.exec(text);
    if (createDeptMatch) {
      let rem = (createDeptMatch[1] || '').trim();
      let leadName = 'Department Lead';
      let budget = 0;

      const budgetMatch = /and\s+budget\s+\$?([\d,]+(?:\.\d+)?)/i.exec(rem);
      if (budgetMatch) {
        budget = Number(budgetMatch[1].replace(/,/g, ''));
        rem = rem.slice(0, budgetMatch.index).trim();
      }
      const leadMatch = /with\s+lead\s+(.+)$/i.exec(rem);
      if (leadMatch) {
        leadName = leadMatch[1].trim();
        rem = rem.slice(0, leadMatch.index).trim();
      }

      const deptName = rem || 'Operations';

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'hr',
        entityKey: 'departments',
        action: 'create',
        payload: {
          name: deptName,
          lead_name: leadName,
          budget_allocation: budget,
        },
        description: `Create HR department "${deptName}" with lead ${leadName}`,
      });
      continue;
    }

    // 8. HR: Create Employee
    // e.g. "Create employee John Smith with email john@company.com role Senior Engineer dept Engineering" or "Create an employee"
    const createEmpMatch = /^(?:create|add|provision)\s+(?:(?:a|an|the|new)\s+)*employee(?:\s+(?:named|called)?\s*(.*?))?$/i.exec(text);
    if (createEmpMatch) {
      let rem = (createEmpMatch[1] || '').trim();
      let email = '';
      let roleTitle = 'Associate';
      let dept = 'General Operations';

      const deptMatch = /dept\s+(.+)$/i.exec(rem);
      if (deptMatch) {
        dept = deptMatch[1].trim();
        rem = rem.slice(0, deptMatch.index).trim();
      }
      const roleMatch = /role\s+(.+)$/i.exec(rem);
      if (roleMatch) {
        roleTitle = roleMatch[1].trim();
        rem = rem.slice(0, roleMatch.index).trim();
      }
      const emailMatch = /with\s+email\s+(\S+@\S+)/i.exec(rem);
      if (emailMatch) {
        email = emailMatch[1].trim();
        rem = rem.slice(0, emailMatch.index).trim();
      }

      const fullName = rem || 'New Employee';
      email = email || `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '') || 'employee'}@example.com`;

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'hr',
        entityKey: 'employees',
        action: 'create',
        payload: {
          full_name: fullName,
          email,
          role_title: roleTitle,
          department_name: dept,
          status: 'active',
          salary: 120000,
          hired_date: new Date().toISOString().slice(0, 10),
        },
        description: `Create employee ${fullName} (${roleTitle}, ${dept})`,
      });
      continue;
    }

    // 9. Support: Create Ticket
    // e.g. "Create ticket Cannot connect to VPN for Acme Corp with priority high" or "Create a ticket"
    const createTicketMatch = /^(?:create|add|open|file)\s+(?:(?:a|an|the|new)\s+)*(?:support\s+)?ticket(?:\s+(?:for|about|titled|named)?\s*(.*?))?$/i.exec(text);
    if (createTicketMatch) {
      let rem = (createTicketMatch[1] || '').trim();
      let customer = 'Client User';
      let priority = 'medium';

      const prioMatch = /with\s+priority\s+(low|medium|high|critical)/i.exec(rem);
      if (prioMatch) {
        priority = prioMatch[1].toLowerCase();
        rem = rem.replace(prioMatch[0], '').trim();
      }
      const forMatch = /for\s+(.+)$/i.exec(rem);
      if (forMatch) {
        customer = forMatch[1].trim();
        rem = rem.slice(0, forMatch.index).trim();
      }

      const subject = rem || 'General Support Ticket';
      const ticketCode = `TCK-${(options.idempotencyKey || subject).slice(-5).toUpperCase()}`;

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'support',
        entityKey: 'tickets',
        action: 'create',
        payload: {
          ticket_code: ticketCode,
          subject,
          customer_name: customer,
          assignee_name: 'Support Operations',
          priority,
          status: 'open',
          created_at: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
        },
        description: `Create support ticket ${ticketCode} ("${subject}")`,
      });
      continue;
    }

    // 10. Projects: Create Task
    // e.g. "Create task Design Architecture for project NextGen assigned to Alice" or "create a task"
    const createTaskMatch = /^(?:create|add)\s+(?:(?:a|an|the|new)\s+)*(?:project\s+)?task(?:\s+(?:for|named|titled)?\s*(.*?))?$/i.exec(text);
    if (createTaskMatch) {
      let rem = (createTaskMatch[1] || '').trim();
      let projectName = 'Core Operations';
      let assigneeName = 'Project Member';

      const assMatch = /assigned\s+to\s+(.+)$/i.exec(rem);
      if (assMatch) {
        assigneeName = assMatch[1].trim();
        rem = rem.slice(0, assMatch.index).trim();
      }
      const projMatch = /for\s+project\s+(.+)$/i.exec(rem);
      if (projMatch) {
        projectName = projMatch[1].trim();
        rem = rem.slice(0, projMatch.index).trim();
      }

      const title = rem || 'Project Milestone Task';

      steps.push({
        stepId: `step-${stepIndex++}`,
        moduleKey: 'projects',
        entityKey: 'tasks',
        action: 'create',
        payload: {
          project_name: projectName,
          title,
          assignee_name: assigneeName,
          priority: 'standard',
          due_date: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
          status: 'todo',
        },
        description: `Create task "${title}" in project ${projectName}`,
      });
      continue;
    }

    // 11. Generic Update/Delete commands
    // e.g. "Update deal dea-123 to Won"
    const updateMatch = /^update\s+(deal|contact|invoice|candidate)\s+([A-Za-z0-9_\-]+)\s+to\s+(.+)$/i.exec(
      text
    );
    if (updateMatch) {
      const entity = updateMatch[1].toLowerCase();
      const targetId = updateMatch[2].trim();
      const newStatus = updateMatch[3].trim();
      const entityModuleMap: Record<string, { moduleKey: ModuleKey; entityKey: string; field: string }> = {
        deal: { moduleKey: 'crm', entityKey: 'deals', field: 'stage' },
        contact: { moduleKey: 'crm', entityKey: 'contacts', field: 'owner_name' },
        invoice: { moduleKey: 'finance', entityKey: 'invoices', field: 'status' },
        candidate: { moduleKey: 'recruitment', entityKey: 'candidates', field: 'stage' },
      };
      const conf = entityModuleMap[entity];
      if (conf) {
        steps.push({
          stepId: `step-${stepIndex++}`,
          moduleKey: conf.moduleKey,
          entityKey: conf.entityKey,
          action: 'update',
          targetId,
          payload: {
            [conf.field]: newStatus,
          },
          description: `Update ${entity} ${targetId} ${conf.field} to ${newStatus}`,
        });
        continue;
      }
    }

    // Delete command
    // e.g. "Delete contact con-123"
    const deleteMatch = /^delete\s+(deal|contact|invoice|task|ticket|product)\s+([A-Za-z0-9_\-]+)$/i.exec(
      text
    );
    if (deleteMatch) {
      const entity = deleteMatch[1].toLowerCase();
      const targetId = deleteMatch[2].trim();
      const entityModuleMap: Record<string, { moduleKey: ModuleKey; entityKey: string }> = {
        deal: { moduleKey: 'crm', entityKey: 'deals' },
        contact: { moduleKey: 'crm', entityKey: 'contacts' },
        invoice: { moduleKey: 'finance', entityKey: 'invoices' },
        task: { moduleKey: 'projects', entityKey: 'tasks' },
        ticket: { moduleKey: 'support', entityKey: 'tickets' },
        product: { moduleKey: 'inventory', entityKey: 'products' },
      };
      const conf = entityModuleMap[entity];
      if (conf) {
        steps.push({
          stepId: `step-${stepIndex++}`,
          moduleKey: conf.moduleKey,
          entityKey: conf.entityKey,
          action: 'delete',
          targetId,
          payload: {},
          description: `Delete ${entity} ${targetId}`,
        });
        continue;
      }
    }

    // If an individual clause could not be matched, throw descriptive error
    throw new Error(
      `Unable to parse directive: "${text}". Supported operations include creating deals, invoices, contacts, tasks, tickets, departments, stock movements, and candidate hiring.`
    );
  }

  if (steps.length === 0) {
    throw new Error(
      `Unable to parse any valid operational directives from prompt: "${prompt}".`
    );
  }

  // Validate step DAG acyclicity
  const sortedSteps = topologicalSort(steps);

  const planId = createId('plan');
  const idempotencyKey = options.idempotencyKey || createId('idemp');

  return {
    id: planId,
    idempotencyKey,
    prompt: prompt.trim(),
    steps: sortedSteps,
    metadata: {
      requestedByUserId: options.userId,
      requestedAt: new Date().toISOString(),
      totalSteps: sortedSteps.length,
    },
  };
}
