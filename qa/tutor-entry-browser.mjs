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
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await context.tracing.start({ screenshots: true, snapshots: true });
      const page = await context.newPage();
      const errors = [];
      const consoleErrors = [];
      const navigations = [];
      const documents = [];
      const lifecycle = [];
      await page.exposeBinding('__qaLifecycle', (_source, event) => lifecycle.push(event));
      await page.addInitScript(() => {
        window.__qaDocumentIdentity = crypto.randomUUID();
        document.addEventListener('submit', event => {
          window.__qaLifecycle({ kind: 'submit', action: event.target.action, submitter: event.submitter?.outerHTML });
        }, true);
        window.addEventListener('pagehide', () => window.__qaLifecycle({ kind: 'pagehide', identity: window.__qaDocumentIdentity }));
      });
      page.on('request', request => {
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
          documents.push({ url: request.url(), method: request.method() });
        }
      });
      page.on('framenavigated', frame => {
        if (frame === page.mainFrame()) navigations.push(frame.url());
      });
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
      try {
        await page.goto(`${base}/qa/tutor-entry.html?flow=${flow}&answer=${answer}`, { waitUntil: 'networkidle' });
        const initialDocument = await page.evaluate(() => window.__qaDocumentIdentity);
        if (flow === 'simple') {
          await page.getByRole('button', { name: "Afficher l'explication" }).click();
        } else {
          await page.getByRole('button', { name: 'Explication question a' }).click();
        }
        const route = page.getByTestId('unified-tutor-explanation-routing');
        await route.waitFor({ timeout: 30000 });
        assert.equal(await page.evaluate(() => window.__qaDocumentIdentity), initialDocument, 'Tutor entry must preserve the original document');
        assert.equal(documents.length, 1, 'Tutor entry must not request another main document');
        assert.equal(await route.getAttribute('data-route'), 'unified', `${flow}, answer ${answer}: actual Tutor explanation should use Unified Explain`);
        assert.equal(await route.getAttribute('data-renderer-eligibility'), 'eligible');
        assert.equal(await route.getAttribute('data-curriculum-resolution'), 'unresolved');
        assert.equal(await route.getAttribute('data-artifact-eligibility'), 'not-eligible');
        assert.equal(await route.getAttribute('data-evidence-eligibility'), 'not-eligible');
        assert.equal(await page.getByTestId('unified-artifact-retrieval').getAttribute('data-status'), 'not-eligible');
        assert.equal(await page.getByTestId('unified-teacher-text').isVisible(), true);
        await page.getByTestId('unified-intro-continue').waitFor();
        const introduction = await page.getByTestId('unified-teacher-text').innerText();
        assert.match(introduction, /multiplier|multiplication/i);
        assert.doesNotMatch(introduction, /distributivité/i, 'remedial narration must not assume technical vocabulary');
        const concept = page.getByTestId('multiplication-table-intro');
        await concept.waitFor();
        assert.match(await concept.innerText(), /tables de multiplication/);
        assert.equal(await concept.getByTestId('multiplication-concept-group').count(), 0);
        assert.equal(await concept.getByTestId('multiplication-place-parts').innerText(), '33 = 30 + 3');
        await page.waitForTimeout(1200);
        assert.equal(await page.getByTestId('unified-teacher-text').innerText(), introduction, 'the introduction does not advance on a timer');
        await page.getByTestId('unified-intro-continue').click();
        await page.getByTestId('unified-checkpoint').waitFor();
        assert.equal(await page.evaluate(() => window.__qaDocumentIdentity), initialDocument, 'continuing the introduction must preserve the document');
        assert.equal(documents.length, 1, 'continuing the introduction must not request another document');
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
        await context.tracing.stop();
      } catch (error) {
        const diagnostic = { navigations, documents, lifecycle, errors, consoleErrors,
          body: await page.locator('body').innerText().catch(() => '') };
        await fs.writeFile(`${screenshotDir}/diagnostic-${flow}-${answer}.json`, JSON.stringify(diagnostic, null, 2));
        console.error(JSON.stringify(diagnostic));
        await page.screenshot({ path: `${screenshotDir}/failure-${flow}-${answer}.png`, fullPage: true }).catch(() => {});
        await context.tracing.stop({ path: `${screenshotDir}/trace-${flow}-${answer}.zip` });
        throw error;
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
