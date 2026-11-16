import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { chromium } from 'playwright';
import { createApp } from '../server/app';
import { openDatabase } from '../server/db';
import { seedDemoData } from '../server/seed';

// This fixture intentionally never loads .env and never opens the workspace database.
const db = openDatabase(':memory:');
seedDemoData(db);
const app = createApp(db);
app.use(express.static(path.resolve('dist')));
app.get('*', (_request, response) => response.sendFile(path.resolve('dist/index.html')));
const server = app.listen(0, '127.0.0.1');
await new Promise<void>((resolve) => server.once('listening', resolve));
const address = server.address();
assert.ok(address && typeof address !== 'string');
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
try {
  const login = await context.request.post(`${origin}/api/auth/login`, {
    headers: { Origin: origin }, data: { email: 'demo@example.com', password: 'demo-pass-2468' },
  });
  assert.equal(login.status(), 200, await login.text());
  const configuration = await context.request.put(`${origin}/api/ai/context`, {
    headers: { Origin: origin },
    data: { businessType: 'saas', currency: 'AUD', unlockedDepartments: ['crm'], catalogs: [{ name: 'SaaS Tier' }] },
  });
  assert.equal(configuration.status(), 200, await configuration.text());
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Assistant/ }).first().click();
  const input = page.locator('#assistant-question');
  const send = page.getByRole('button', { name: 'Send message', exact: true });
  const respond = async (value: string) => {
    await input.fill(value);
    const responsePromise = page.waitForResponse((response) => response.url().endsWith('/api/ai/execute') && response.request().method() === 'POST');
    await send.click();
    const response = await responsePromise;
    assert.equal(response.status(), 200, await response.text());
    return response.json();
  };
  const incomplete = await respond('Add a product');
  assert.equal(incomplete.dialogue.status, 'INCOMPLETE');
  assert.equal(incomplete.receipt, undefined);
  assert.equal(db.prepare('SELECT count(*) AS count FROM ai_saas_plans').get()!.count, 0);
  // A question during slot filling must leave the pending action untouched.
  await input.fill('How many tickets?');
  const questionResponse = page.waitForResponse(response => response.url().endsWith('/api/ai/query') && response.request().method() === 'POST');
  await send.click();
  assert.equal((await questionResponse).status(), 200);
  await page.getByRole('button', { name: '+ SaaS Tier', exact: true }).waitFor();
  const hintResponse = page.waitForResponse((response) => response.url().endsWith('/api/ai/execute') && response.request().method() === 'POST');
  await page.getByRole('button', { name: '+ SaaS Tier', exact: true }).click();
  assert.equal((await hintResponse).status(), 200);
  await respond('Enterprise API');
  await respond('499');
  const complete = await respond('monthly');
  assert.equal(complete.dialogue.status, 'READY');
  assert.equal(complete.receipt.status, 'COMPLETED');
  await page.getByText('Subscription plan created.', { exact: true }).waitFor();
  await page.getByText('Receipt and verification', { exact: true }).click();
  await page.getByText('WORKFLOW COMPLETED', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Verify SHA-256 & seal', exact: true }).click();
  await page.getByText('PROOF VERIFIED · COMPLETED', { exact: true }).waitFor();
  assert.deepEqual(consoleErrors, []);
  await mkdir('build', { recursive: true });
  await page.screenshot({ path: 'build/ai-ui-check.png', fullPage: true });
  const financeConfiguration = await context.request.put(`${origin}/api/ai/context`, {
    headers: { Origin: origin }, data: { businessType: 'general', currency: 'AUD', unlockedDepartments: ['finance'] },
  });
  assert.equal(financeConfiguration.status(), 200, await financeConfiguration.text());
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Assistant/ }).first().click();
  await page.getByRole('button', { name: 'Add an expense', exact: true }).waitFor();
  assert.equal(await page.getByLabel('Department', { exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Autonomous Execution', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Company settings', exact: true }).click();
  await page.getByRole('dialog', { name: 'Company settings' }).waitFor();
  assert.equal(await page.getByLabel('Business type', { exact: true }).inputValue(), 'general');
  await page.getByRole('button', { name: 'Close settings', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: /Add a product/ }).count(), 0);
  const financeResponse = page.waitForResponse(response => response.url().endsWith('/api/ai/execute') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Add an expense', exact: true }).click();
  const expense = await financeResponse;
  assert.equal(expense.status(), 200, await expense.text());
  const expenseBody = await expense.json();
  assert.equal(expenseBody.dialogue.context.activeDepartment, 'finance');
  assert.equal(expenseBody.dialogue.status, 'INCOMPLETE');
  assert.equal(expenseBody.receipt, undefined);
  assert.deepEqual(consoleErrors, []);
  console.log(JSON.stringify({ status: 'PASS', checks: ['single input', 'live hint chips', 'question during slot filling', 'zero-write incomplete', 'automatic READY execution', 'expandable proof', 'browser SHA-256', 'server seal authenticity', 'automatic Finance routing', 'company settings dialog', 'no browser exceptions'], screenshot: 'build/ai-ui-check.png', receiptId: complete.receipt.receiptId }, null, 2));
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close();
}
