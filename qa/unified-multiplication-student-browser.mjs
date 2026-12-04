import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const screenshotDir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/multiplication-student-layout';
await fs.mkdir(screenshotDir, { recursive: true });
const authoredArtifacts = JSON.parse(await fs.readFile(new URL('./fixtures/stuwy_cm1_multiplications_batch_001.json', import.meta.url), 'utf8'));
const firstArtifact = authoredArtifacts.find(artifact => artifact.canonicalExample.expression === '23 × 4');
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });

try {
  for (const width of [320, 375, 390, 447, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/qa/unified-multiplication-student.html?expression=23%20%C3%97%204`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-explain-tutor-session').waitFor({ timeout: 60000 });
    await page.getByRole('button', { name: 'Rejouer', exact: true }).click();
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();

    const teacher = page.getByTestId('unified-teacher-text');
    const question = page.getByTestId('unified-checkpoint-question');
    const input = page.getByLabel('Ta réponse');
    assert.equal(await teacher.isVisible(), true);
    assert.equal(await question.innerText(), 'Combien font 3 × 4 ?');
    assert.equal(await input.isVisible(), true);
    assert.equal(await page.getByRole('button', { name: 'Valider', exact: true }).isVisible(), true);
    assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-position="0"]').innerText(), '3');
    assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-position="0"]').getAttribute('data-active-digit'), 'true');
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), null);
    assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0);

    const widthChecks = await page.evaluate(() => {
      const bounds = ['[data-testid="unified-teacher-text"]', '[data-testid="unified-math-board"]', '[data-testid="unified-checkpoint"]', '[aria-label="Contrôles de l’explication"]']
        .map(selector => {
          const element = document.querySelector(selector);
          const rect = element?.getBoundingClientRect();
          return { selector, exists: Boolean(element), left: rect?.left ?? 0, right: rect?.right ?? 0, width: rect?.width ?? 0, scrollWidth: element?.scrollWidth ?? 0, clientWidth: element?.clientWidth ?? 0 };
        });
      const buttons = [...document.querySelectorAll('[aria-label="Contrôles de l’explication"] button')].map(button => button.getBoundingClientRect().toJSON());
      const overlaps = buttons.flatMap((a, index) => buttons.slice(index + 1).filter(b => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)));
      return { bounds, overlaps, documentWidth: document.documentElement.scrollWidth, viewportWidth: window.innerWidth, boardScrollWidth: document.querySelector('[data-testid="multiplication-board-scroll-region"]')?.scrollWidth, boardClientWidth: document.querySelector('[data-testid="multiplication-board-scroll-region"]')?.clientWidth };
    });
    assert.equal(widthChecks.documentWidth, width, `document overflow at ${width}px`);
    assert.equal(widthChecks.boardScrollWidth <= widthChecks.boardClientWidth, true, `board requires horizontal scrolling at ${width}px`);
    assert.deepEqual(widthChecks.overlaps, [], `controls overlap at ${width}px`);
    for (const item of widthChecks.bounds) {
      assert.equal(item.exists, true, `${item.selector} missing at ${width}px`);
      assert(item.left >= -1 && item.right <= width + 1, `${item.selector} clipped at ${width}px: ${JSON.stringify(item)}`);
    }
    if (width === 320 || width === 1280) await page.screenshot({ path: `${screenshotDir}/student-checkpoint-${width}px.png`, fullPage: true });
    await page.getByTestId('unified-checkpoint').scrollIntoViewIfNeeded();
    const checkpointBounds = await page.getByTestId('unified-checkpoint').boundingBox();
    const shellBounds = await page.getByTestId('explanation-modal-shell').boundingBox();
    assert(checkpointBounds && shellBounds && checkpointBounds.y >= shellBounds.y && checkpointBounds.y + checkpointBounds.height <= shellBounds.y + shellBounds.height, `checkpoint must remain reachable inside the modal at ${width}px`);
    if (width === 320 || width === 1280) await page.screenshot({ path: `${screenshotDir}/student-response-controls-${width}px.png`, fullPage: true });

    await input.fill('11');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.equal(await page.getByTestId('unified-feedback').innerText(), firstArtifact.events.find(event => event.eventRef === 'multiplication:digit:row0:column0').remediation.tooLow);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.equal(await page.getByTestId('unified-hint').innerText(), firstArtifact.events.find(event => event.eventRef === 'multiplication:digit:row0:column0').hints[0]);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.equal(await page.getByTestId('unified-hint').innerText(), firstArtifact.events.find(event => event.eventRef === 'multiplication:digit:row0:column0').hints[1]);
    await input.fill('11');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.equal(await page.getByTestId('guided-demonstration').innerText(), firstArtifact.events.find(event => event.eventRef === 'multiplication:digit:row0:column0').remediation.afterRepeatedErrors);
    await input.fill('12');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.match(await page.getByTestId('unified-feedback').innerText(), /^Correct/);
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), '12');
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-active-column'), '1');
    assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), '1');
    assert.equal(await page.locator('[data-testid="multiplication-carry-row"] [data-position="1"]').getAttribute('data-carry-kind'), 'incoming');
    await page.getByRole('button', { name: 'Précédent', exact: true }).click();
    assert.equal(await page.getByTestId('unified-checkpoint').count(), 1, 'back navigation returns to checkpoint state');
    await page.getByRole('button', { name: 'Rejouer', exact: true }).click();
    assert.equal(await page.getByTestId('unified-checkpoint').count(), 0, 'replay returns to intro state');
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    await page.getByLabel('Ta réponse').fill('12');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    assert.equal(await page.getByTestId('unified-complete').count(), 1);
    await page.getByRole('button', { name: 'Retourner à mon exercice original' }).click();
    assert.equal(await page.getByTestId('original-homework-returned').count(), 1);
    assert.deepEqual(errors, []);
    console.log(`PASS embedded student layout and interaction at ${width}px`);
    await page.close();
  }

  for (const width of [390, 1280]) {
    for (const artifact of authoredArtifacts) {
      const expression = artifact.canonicalExample.expression;
      const [, leftText, rightText] = expression.match(/^(\d+) × (\d+)$/) ?? [];
      assert(leftText && rightText, `unexpected authored multiplication expression: ${expression}`);
      const left = Number(leftText);
      const right = Number(rightText);
      const operandDigits = leftText.split('').reverse().map(Number);
      const artifactEvents = new Map(artifact.events.map(event => [event.eventRef, event]));
      const safeExpression = expression.replace(/\s/g, '').replace('×', 'x');
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`${base}/qa/unified-multiplication-student.html?expression=${encodeURIComponent(expression)}`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('unified-explain-tutor-session').waitFor({ timeout: 60000 });
      await page.getByRole('button', { name: 'Rejouer', exact: true }).click();
      await page.getByRole('button', { name: 'Suivant', exact: true }).click();
      assert.equal((await page.getByTestId('teaching-content-provenance').innerText()).toLocaleLowerCase('fr'), 'explication du professeur · contenu externe validé');

      let carry = 0;
      for (let column = 0; column < operandDigits.length; column += 1) {
        const digit = operandDigits[column];
        const intermediate = digit * right + carry;
        const writtenDigit = intermediate % 10;
        const outgoingCarry = Math.floor(intermediate / 10);
        const eventRef = `multiplication:digit:row0:column${column}`;
        const authoredEvent = artifactEvents.get(eventRef);
        assert(authoredEvent, `${artifact.artifactId}: missing authored event ${eventRef}`);
        assert.equal(await page.getByTestId('unified-teacher-text').innerText(), authoredEvent.explanation, `${artifact.artifactId}: authored explanation changed at column ${column}`);
        assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-active-digit="true"]').getAttribute('data-digit-value'), String(digit));
        assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-active-digit="true"]').getAttribute('data-position'), String(column));
        assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), String(carry));
        const name = `${artifact.artifactId}-${safeExpression}-column-${column}-${width}px`;

        if (column === 0) {
          assert.equal(await page.getByTestId('unified-checkpoint-question').innerText(), authoredEvent.question);
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), null);
          assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0);
          assert.doesNotMatch(`${await page.getByTestId('unified-teacher-text').innerText()} ${await authoredEvent.question}`, new RegExp(`\\b${intermediate}\\b`));
          await page.screenshot({ path: `${screenshotDir}/${name}-checkpoint-before.png`, fullPage: true });
          await page.getByLabel('Ta réponse').fill(String(intermediate));
          await page.getByRole('button', { name: 'Valider', exact: true }).click();
          assert.match(await page.getByTestId('unified-feedback').innerText(), /^Correct/);
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), String(intermediate));
          await page.screenshot({ path: `${screenshotDir}/${name}-checkpoint-after.png`, fullPage: true });
        } else {
          const carryCell = page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column}"]`);
          assert.equal(await carryCell.getAttribute('data-carry-value'), String(carry));
          assert.equal(await carryCell.getAttribute('data-carry-kind'), 'incoming');
          assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column - 1}"][data-carry-value]`).count(), 0, 'consumed carry is removed from the prior column');
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), String(intermediate));
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-written-digit'), String(writtenDigit));
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-outgoing-carry'), String(outgoingCarry));
          await page.screenshot({ path: `${screenshotDir}/${name}-carry-consumed.png`, fullPage: true });
        }
        if (outgoingCarry > 0 && column + 1 < operandDigits.length) {
          assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column + 1}"]`).getAttribute('data-carry-value'), String(outgoingCarry));
        }
        carry = outgoingCarry;
        if (column + 1 < operandDigits.length) await page.getByRole('button', { name: 'Suivant', exact: true }).click();
      }

      const completion = artifactEvents.get('complete');
      assert(completion);
      await page.getByRole('button', { name: 'Suivant', exact: true }).click();
      assert.equal(await page.getByTestId('unified-teacher-text').innerText(), completion.explanation);
      assert.equal(await page.getByRole('button', { name: 'Retourner à mon exercice original' }).isVisible(), true);
      await page.screenshot({ path: `${screenshotDir}/${artifact.artifactId}-${safeExpression}-complete-${width}px.png`, fullPage: true });
      assert.deepEqual(errors, [], `${artifact.artifactId}: browser errors`);
      console.log(`PASS exact authored artifact ${artifact.artifactId} at ${width}px`);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
