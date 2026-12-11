import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const dir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/teacher-portal';
const projectRef = 'sibprjxhbxahouejygeu';
const studentId = 'c0ffee00-0000-4000-8000-000000000001';
const code = 'ABCD2345EFGH';
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
const report = [];

for (const width of [1280, 375]) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 500, hasTouch: width < 500 });
  const page = await context.newPage();
  let requestState = null;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ storageKey, id }) => {
    localStorage.setItem(storageKey, JSON.stringify({
      access_token: 'qa.access-token', refresh_token: 'qa-refresh-token', token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id, aud: 'authenticated', role: 'authenticated', email: 'student@example.test', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    }));
  }, { storageKey: `sb-${projectRef}-auth-token`, id: studentId });
  await page.route('**/rest/v1/rpc/**', async route => {
    const rpcName = new URL(route.request().url()).pathname.split('/').pop();
    const body = route.request().postDataJSON() ?? {};
    const action = rpcName === 'teacher_portal_rpc' ? body.action : rpcName;
    let result = null;
    if (action === 'family_bootstrap') result = { isFamily: false, isGuardian: false, pinConfigured: false };
    else if (action === 'enrollment_status') {
      result = requestState ? [{ id: 'request-1', class_id: 'class-1', class_name: 'CM2 – Mathématiques', status: requestState, created_at: new Date().toISOString() }] : [];
      console.log(`QA enrollment_status state=${requestState ?? 'none'} rows=${result.length}`);
    }
    else if (action === 'use_class_invitation') {
      const redeem = Boolean(body.redeem);
      if (redeem) { requestState = 'pending'; result = { status: 'pending' }; console.log('QA enrollment request accepted by mock'); }
      else result = { status: 'preview', className: 'CM2 – Mathématiques', teacherName: 'Samira Martin' };
    } else result = [];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(result) });
  });

  await page.goto(`${base}/join-class#${code}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByLabel('Invitation code').waitFor({ timeout: 30000 });
  assert.equal(await page.getByLabel('Invitation code').inputValue(), code);
  await page.getByRole('button', { name: 'Check invitation' }).click();
  await page.getByText('CM2 – Mathématiques').waitFor();
  await page.screenshot({ path: `${dir}/join-preview-${width}.png`, fullPage: true });
  assert.equal(await page.getByRole('button', { name: 'Request to join class' }).isVisible(), true);
  await page.getByRole('button', { name: 'Request to join class' }).click();
  await page.getByText('Enrollment request pending.').waitFor();
  await page.screenshot({ path: `${dir}/join-pending-${width}.png`, fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no horizontal overflow');

  await page.reload({ waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction(() => /pending|en attente/i.test(document.body.innerText), undefined, { timeout: 15000 });
  } catch {
    console.log(`POST_RELOAD_BODY width=${width}: ${await page.locator('body').innerText()}`);
    throw new Error('Pending enrollment status did not appear after reload');
  }
  assert.match(await page.locator('body').innerText(), /pending|en attente/i, 'pending request persists across reload');
  assert.deepEqual(errors, [], `no browser runtime errors at width ${width}`);
  report.push({ viewport: width, result: 'PASS', checks: ['invitation code restored from link', 'limited class preview shown', 'request submitted', 'pending status persisted across reload', 'no horizontal overflow'] });
  await context.close();
}

await browser.close();
await fs.writeFile(`${dir}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
