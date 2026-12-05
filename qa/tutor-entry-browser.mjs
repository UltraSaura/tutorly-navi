import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8090';
const screenshotDir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/tutor-entry';
await fs.mkdir(screenshotDir, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
try {
  for (const flow of ['simple', 'grouped']) {
    for (const answer of ['4', '77', '90']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errors = [];
      const consoleErrors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
      await page.goto(`${base}/qa/tutor-entry.html?flow=${flow}&answer=${answer}`);
      if (flow === 'simple') {
        await page.getByRole('button', { name: "Afficher l'explication" }).click();
      } else {
        await page.getByRole('button', { name: 'Explication question a' }).click();
      }
      const route = page.getByTestId('unified-tutor-explanation-routing');
      try {
        await route.waitFor({ timeout: 10000 });
      } catch {
        throw new Error(`Tutor route missing for ${flow}/${answer}. Page errors: ${errors.join(' | ')}. Console errors: ${consoleErrors.join(' | ')}. Body: ${(await page.locator('body').innerText()).slice(0, 1200)}`);
      }
      assert.equal(await route.getAttribute('data-route'), 'unified', `${flow}, answer ${answer}: actual Tutor explanation should use Unified Explain`);
      assert.equal(await route.getAttribute('data-renderer-eligibility'), 'eligible');
      assert.equal(await route.getAttribute('data-curriculum-resolution'), 'unresolved');
      assert.equal(await route.getAttribute('data-artifact-eligibility'), 'not-eligible');
      assert.equal(await route.getAttribute('data-evidence-eligibility'), 'not-eligible');
      assert.equal(await page.getByTestId('unified-artifact-retrieval').getAttribute('data-status'), 'not-eligible');
      assert.equal(await page.getByTestId('unified-teacher-text').isVisible(), true);
      assert.equal(await page.locator('[data-route="legacy"]').count(), 0);
      const telemetry = await page.evaluate(() => (window).__tutorEntryTelemetry);
      assert.equal(telemetry.providerCalls, 0, `${flow}: provider calls are forbidden`);
      assert.equal(telemetry.tables.includes('learner_explanations_cache'), false, `${flow}: legacy cache must be bypassed`);
      assert.deepEqual(errors, []);
      if (answer === '4') {
        await page.screenshot({ path: `${screenshotDir}/${flow}-23x4-unified-desktop.png`, fullPage: true });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: `${screenshotDir}/${flow}-23x4-unified-mobile.png`, fullPage: true });
      }
      console.log(`PASS actual ${flow} Tutor entry, 23 × 4 wrong answer ${answer}: Unified renderer, curriculum-safe deterministic fallback, no provider/cache`);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
