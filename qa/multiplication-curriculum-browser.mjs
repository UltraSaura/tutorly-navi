import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
try {
  for (const width of [1280, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/functions/v1/**', route => route.abort());
    await page.goto((process.env.QA_BASE_URL || 'http://127.0.0.1:8090') + '/qa/unified-multiplication-student.html?expression=33%20%C3%97%206&profile=cm2&assistance=guided');
    await page.getByTestId('multiplication-table-intro').waitFor();
    assert.match(await page.getByTestId('unified-teacher-text').innerText(), /tables de multiplication/);
    assert.equal(await page.getByTestId('multiplication-concept-group').count(), 0);
    await page.getByTestId('unified-primary-continue').click();
    await page.getByTestId('unified-checkpoint').waitFor();
    await page.getByTestId('unified-hint-button').click();
    assert.match(await page.getByTestId('unified-hint').innerText(), /tables de multiplication/);
    await page.getByTestId('request-multiplication-visual-help').click();
    assert.equal(await page.getByRole('button', { name: 'Voir les groupes égaux' }).count(), 0);
    await page.getByRole('button', { name: 'Utiliser les tables' }).click();
    await page.getByTestId('multiplication-table-remediation').waitFor();
    console.log(`PASS: CM2 multiplication guidance at ${width}px`);
    await page.close();
  }
} finally { await browser.close(); }
