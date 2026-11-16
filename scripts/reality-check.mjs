import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const ARTIFACT_DIR = '/Users/sshemanth/.gemini/antigravity/brain/36cf0f5d-9970-490a-8dce-4f9a97b4773b';
const SCREENSHOT_DIR = path.join(ARTIFACT_DIR, 'screenshots');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function runRealityCheck() {
  console.log('🚀 Starting Reality Check Browser Walkthrough...');
  const browser = await chromium.launch({
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();

  try {
    // 1. Navigate to localhost:3000
    console.log('📍 Navigating to http://localhost:3000');
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01_landing_page.png'), fullPage: true });

    // 2. Launch Demo from Landing Page
    console.log('🔑 Logging into Meridian Enterprise via Live Demo');
    const demoButton = page.locator('button:has-text("Live Demo")').first();
    await demoButton.click();

    // Wait for workspace navigation rail
    await page.waitForSelector('nav[aria-label="Department Modules"]', { timeout: 10000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02_workspace_loaded.png'), fullPage: true });

    // 3. Navigate to AI Assistant
    console.log('🤖 Navigating to AI Business Assistant module');
    const assistantNav = page.locator('button:has-text("Assistant")').first();
    await assistantNav.click();

    // Wait for AI Assistant view to appear
    await page.waitForSelector('#assistant-question', { timeout: 10000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03_assistant_ready.png'), fullPage: true });

    // 4. Trigger Autonomous Multi-Step Execution (Deal + Invoice)
    console.log('⚡ Triggering multi-step autonomous execution (Deal + Invoice)');
    const sampleButton = page.locator('button:has-text("Close Acme deal & issue invoice")').first();
    await sampleButton.click();

    // Wait for execution receipt card to appear (zero human in the loop!)
    console.log('⏳ Awaiting autonomous completion (Zero Human in the Loop)...');
    await page.waitForSelector('text=CRYPTOGRAPHIC PROOF VERIFIED', { timeout: 15000 });
    await page.waitForTimeout(1200);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04_execution_receipt_completed.png'), fullPage: true });

    // 5. Expand Before/After State Diff Drawer
    console.log('🔍 Expanding Before/After State Diff Drawer');
    const diffButton = page.locator('button:has-text("Diff")').first();
    await diffButton.click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05_diff_drawer_expanded.png'), fullPage: true });

    // 6. Test One-Click Copy for HMAC Seal / Merkle Root
    console.log('📋 Testing 1-click cryptographic seal copy');
    const copyRootBtn = page.locator('button[aria-label="Copy Merkle State Root"]').first();
    if (await copyRootBtn.count() > 0) {
      await copyRootBtn.click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06_seal_copied_state.png'), fullPage: true });
    }

    // 7. Trigger Mid-Workflow Failure to test Saga Compensating Rollback in UI
    console.log('🔄 Triggering mid-workflow failure to verify Saga Compensating Rollback UI');
    const inputField = page.locator('#assistant-question');
    await inputField.fill('Execute: Create deal Rollback Test for $10,000, create invoice for Rollback Test, and deduct 99999 units of SKU-HW-BLADE-900');
    
    const sendButton = page.locator('button[type="submit"]:has-text("Execute")');
    await sendButton.click();

    // Wait for rollback receipt to appear
    console.log('⏳ Awaiting compensating rollback receipt...');
    await page.waitForSelector('text=TRANSACTION ROLLED BACK', { timeout: 15000 });
    await page.waitForTimeout(1200);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07_rollback_receipt_card.png'), fullPage: true });

    console.log('✅ Reality check walkthrough complete! All screenshots captured.');
  } catch (err) {
    console.error('❌ Reality check failed:', err);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'error_state.png'), fullPage: true });
    throw err;
  } finally {
    await browser.close();
  }
}

runRealityCheck();
