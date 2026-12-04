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
    await input.fill('12');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.match(await page.getByTestId('unified-feedback').innerText(), /^Correct/);
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), '12');
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-active-column'), '1');
    assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), '1');
    assert.equal(await page.locator('[data-testid="multiplication-carry-row"] [data-position="1"]').getAttribute('data-carry-kind'), 'incoming');
    await page.getByRole('button', { name: 'Précédent', exact: true }).click();
    assert.equal(await page.getByTestId('unified-checkpoint').count(), 0, 'back navigation preserves completed checkpoint state');
    await page.getByRole('button', { name: 'Rejouer', exact: true }).click();
    assert.equal(await page.getByTestId('unified-checkpoint').count(), 0, 'replay returns to intro state');
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    await page.getByLabel('Ta réponse').fill('12');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    await page.getByLabel('Ta réponse').fill('9');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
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
        const preAnswerTeacherText = await page.getByTestId('unified-teacher-text').innerText();
        if (column === 0) {
          assert.equal(preAnswerTeacherText, authoredEvent.explanation, `${artifact.artifactId}: safe first authored explanation changed`);
        } else {
          assert.notEqual(preAnswerTeacherText, authoredEvent.explanation, `${artifact.artifactId}: answer-bearing authored explanation shown before response at column ${column}`);
          assert.doesNotMatch(preAnswerTeacherText, new RegExp(`\\b${intermediate}\\b`), `${artifact.artifactId}: intermediate answer leaked through narration`);
        }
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
          await page.getByRole('button', { name: /Indice/ }).click();
          assert.equal(await page.getByTestId('unified-hint').isVisible(), true);
          await page.getByLabel('Ta réponse').fill(String(intermediate));
          await page.getByRole('button', { name: 'Valider', exact: true }).click();
          assert.match(await page.getByTestId('unified-feedback').innerText(), /^Correct/);
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), String(intermediate));
          assert.equal(await page.getByTestId('unified-teacher-text').innerText(), authoredEvent.explanation, `${artifact.artifactId}: authored explanation released after response at column ${column}`);
          await page.screenshot({ path: `${screenshotDir}/${name}-checkpoint-after.png`, fullPage: true });
        } else {
          const carryCell = page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column}"]`);
          assert.equal(await carryCell.getAttribute('data-carry-value'), String(carry));
          assert.equal(await carryCell.getAttribute('data-carry-kind'), 'incoming');
          assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column - 1}"][data-carry-value]`).count(), 0, 'consumed carry is removed from the prior column');
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), null, 'current answer remains concealed');
          await page.screenshot({ path: `${screenshotDir}/${name}-carry-consumed-before-response.png`, fullPage: true });
          await page.getByRole('button', { name: /Indice/ }).click();
          assert.equal(await page.getByTestId('unified-hint').isVisible(), true);
          await page.getByLabel('Ta réponse').fill(String(intermediate));
          await page.getByRole('button', { name: 'Valider', exact: true }).click();
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), String(intermediate));
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-written-digit'), String(writtenDigit));
          assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-outgoing-carry'), String(outgoingCarry));
          assert.equal(await page.getByTestId('unified-teacher-text').innerText(), authoredEvent.explanation, `${artifact.artifactId}: authored explanation released after response at column ${column}`);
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

  const multiplicationEventsFor = (left, right) => {
    const multiplicandDigits = String(left).split('').reverse().map(Number);
    const multiplierDigits = String(right).split('').reverse().map(Number);
    const steps = [];
    const partials = [];
    multiplierDigits.forEach((multiplierDigit, row) => {
      let carry = 0;
      const digitsByPosition = {};
      multiplicandDigits.forEach((digit, column) => {
        const intermediate = digit * multiplierDigit + carry;
        const outgoingCarry = Math.floor(intermediate / 10);
        const resultPosition = column + row;
        const item = { row, column, resultPosition, digit, multiplierDigit, incomingCarry: carry, intermediate, writtenDigit: intermediate % 10, outgoingCarry };
        steps.push(item);
        digitsByPosition[resultPosition] = item.writtenDigit;
        carry = outgoingCarry;
      });
      if (carry > 0) digitsByPosition[multiplicandDigits.length + row] = carry;
      if (row > 0 && steps.length) steps[steps.length - 1].partialProduct = left * multiplierDigit * (10 ** row);
      partials.push(digitsByPosition);
    });
    const maxColumn = Math.max(0, ...partials.flatMap(row => Object.keys(row).map(Number)));
    let carry = 0;
    const sums = [];
    for (let column = 0; column <= maxColumn || carry > 0; column += 1) {
      const addends = partials.map(row => row[column] ?? 0);
      const total = addends.reduce((sum, digit) => sum + digit, carry);
      const outgoingCarry = Math.floor(total / 10);
      sums.push({ column, addends, incomingCarry: carry, total, writtenDigit: total % 10, outgoingCarry });
      carry = outgoingCarry;
    }
    return { steps, sums, product: left * right };
  };
  const openFirstCheckpoint = async (page, expression, mode) => {
    await page.goto(`${base}/qa/unified-multiplication-student.html?expression=${encodeURIComponent(expression)}&assistance=${mode}`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-explain-tutor-session').waitFor({ timeout: 60000 });
    await page.getByRole('button', { name: 'Rejouer', exact: true }).click();
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    assert.equal((await page.getByTestId('multiplication-assistance-mode').innerText()).includes(mode === 'independent' ? 'Autonome' : mode === 'guided' ? 'Guidée' : 'Pas à pas'), true);
    assert.equal(await page.getByRole('button', { name: /Lecture automatique/ }).isDisabled(), true, 'automatic playback must stop at a student checkpoint');
  };
  const solveEventChecks = async (page, step, right, useHint = false) => {
    const eventRef = `multiplication:digit:row${step.row}:column${step.column}`;
    for (let guard = 0; guard < 12; guard += 1) {
      const checkpoint = page.getByTestId('unified-checkpoint');
      if (await checkpoint.count() === 0 || await checkpoint.getAttribute('data-event-ref') !== eventRef) break;
      const target = await checkpoint.getAttribute('data-checkpoint-target');
      const answerMap = {
        intermediate: step.intermediate,
        'multiplication-fact': step.digit * step.multiplierDigit,
        'incoming-carry': step.incomingCarry,
        'written-digit': step.writtenDigit,
        'outgoing-carry': step.outgoingCarry,
        'place-value': ['unités', 'dizaines', 'centaines', 'milliers'][step.resultPosition] ?? `rang ${step.resultPosition + 1}`,
        'partial-product': step.partialProduct,
      };
      assert.notEqual(answerMap[target], undefined, `no deterministic answer for checkpoint target ${target}`);
      if (target === 'incoming-carry') {
        const carryCell = page.locator(`[data-testid="multiplication-carry-row"] [data-position="${step.column}"]`);
        assert.equal(await carryCell.getAttribute('data-carry-value'), null, 'incoming carry answer must stay concealed at its checkpoint');
        assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), null, 'incoming carry must not leak through board metadata');
        assert.match(await page.getByTestId('active-multiplication-calculation').innerText(), /\+ \? = \?/);
      }
      if (target === 'place-value') {
        const activeDigit = page.locator('[data-testid="multiplicand-row"] [data-active-digit="true"]');
        assert.doesNotMatch((await activeDigit.getAttribute('aria-label')) ?? '', /unités|dizaines|centaines|milliers/);
      }
      if (useHint) await page.getByRole('button', { name: /Indice/ }).click();
      const previousCheckpointId = await checkpoint.getAttribute('data-checkpoint-id');
      await page.getByLabel('Ta réponse').fill(String(answerMap[target]));
      await page.getByRole('button', { name: 'Valider', exact: true }).click();
      await page.waitForFunction(previousId => {
        const current = document.querySelector('[data-testid="unified-checkpoint"]');
        return !current || current.getAttribute('data-checkpoint-id') !== previousId;
      }, previousCheckpointId);
    }
  };

  // All original authored drafts are rendered through each assistance mode in a synthetic session.
  for (const artifact of authoredArtifacts) {
    const expression = artifact.canonicalExample.expression;
    const [, leftText, rightText] = expression.match(/^(\d+) × (\d+)$/) ?? [];
    assert(leftText && rightText);
    for (const mode of ['independent', 'guided', 'intensive']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      await openFirstCheckpoint(page, expression, mode);
      assert.equal((await page.getByTestId('teaching-content-provenance').innerText()).toLocaleLowerCase('fr'), 'explication du professeur · contenu externe validé');
      assert.equal(await page.getByTestId('unified-checkpoint').getAttribute('data-event-ref'), 'multiplication:digit:row0:column0');
      assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), null, 'initial checkpoint answer must be concealed');
      const steps = multiplicationEventsFor(Number(leftText), Number(rightText)).steps;
      for (let column = 0; column < steps.length; column += 1) {
        if (column > 0) await page.getByRole('button', { name: 'Suivant', exact: true }).click();
        const step = steps[column];
        assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-active-column'), String(step.column));
        assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-active-row'), String(step.row));
        assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), String(step.incomingCarry));
        await solveEventChecks(page, step, Number(rightText), true);
        assert.equal(await page.getByTestId('unified-teacher-text').innerText(), artifact.events.find(item => item.eventRef === `multiplication:digit:row${step.row}:column${step.column}`).explanation, `${expression} ${mode}: full authored explanation released after the event response`);
        if (column === 0) await page.screenshot({ path: `${screenshotDir}/artifact-${leftText}x${rightText}-${mode}-first-event-390px.png`, fullPage: true });
      }
      await page.getByRole('button', { name: 'Suivant', exact: true }).click();
      assert.equal(await page.getByTestId('unified-complete').count(), 1, `${expression} ${mode}: full authored lesson should complete`);
      assert.equal(await page.getByTestId('multiplication-final-result').innerText(), `${expression} = ${Number(leftText) * Number(rightText)}`);
      await page.close();
      console.log(`PASS complete ${expression} teaching sequence in ${mode} assistance mode`);
    }
  }

  // The multi-row pathway asks column-wise partial-product addition without leaking the current total.
  {
    const page = await browser.newPage({ viewport: { width: 447, height: 900 }, reducedMotion: 'reduce' });
    const context = multiplicationEventsFor(24, 13);
    await openFirstCheckpoint(page, '24 × 13', 'intensive');
    for (let index = 0; index < context.steps.length; index += 1) {
      if (index > 0) await page.getByRole('button', { name: 'Suivant', exact: true }).click();
      const step = context.steps[index];
      assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-active-row'), String(step.row));
      assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-active-column'), String(step.column));
      await solveEventChecks(page, step, step.multiplierDigit, true);
      if (step.row === 1 && step.column === 1) {
        assert.equal(await page.locator('[data-testid="partial-product-1"]').count(), 1);
        assert.equal((await page.locator('[data-testid="partial-product-1"]').innerText()).replace(/\s+/g, ''), '+24');
      }
    }
    const sumSteps = context.sums;
    for (let index = 0; index < sumSteps.length; index += 1) {
      await page.getByRole('button', { name: 'Suivant', exact: true }).click();
      const step = sumSteps[index];
      assert.equal(await page.getByTestId('active-multiplication-sum').getAttribute('data-column'), String(step.column));
      for (let guard = 0; guard < 4; guard += 1) {
        const checkpoint = page.getByTestId('unified-checkpoint');
        if (await checkpoint.count() === 0 || await checkpoint.getAttribute('data-event-ref') !== `multiplication:sum:column${step.column}`) break;
        assert.equal(await page.getByTestId('active-multiplication-sum').getAttribute('data-total'), null, 'current partial-product sum remains concealed');
        const target = await checkpoint.getAttribute('data-checkpoint-target');
        const expected = { 'addition-total': step.total, 'addition-digit': step.writtenDigit, 'addition-carry': step.outgoingCarry }[target];
        assert.notEqual(expected, undefined, `no deterministic answer for ${target}`);
        await page.getByRole('button', { name: /Indice/ }).click();
        const previousId = await checkpoint.getAttribute('data-checkpoint-id');
        await page.getByLabel('Ta réponse').fill(String(expected));
        await page.getByRole('button', { name: 'Valider', exact: true }).click();
        await page.waitForFunction(previous => { const current = document.querySelector('[data-testid="unified-checkpoint"]'); return !current || current.getAttribute('data-checkpoint-id') !== previous; }, previousId);
      }
      assert.equal(await page.getByTestId('active-multiplication-sum').getAttribute('data-total'), String(step.total));
      assert.equal(await page.getByTestId('active-multiplication-sum').getAttribute('data-written-digit'), String(step.writtenDigit));
      if (step.outgoingCarry > 0) {
        assert.equal(await page.locator(`[data-testid="addition-carry-row"] [data-position="${step.column + 1}"]`).getAttribute('data-carry-value'), String(step.outgoingCarry));
      }
      if (index === 1) await page.screenshot({ path: `${screenshotDir}/24x13-partial-product-addition-carry-447px.png`, fullPage: true });
    }
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '24 × 13 = 312');
    await page.close();
    console.log('PASS multi-row 24 × 13 partial products, addition checkpoints and carry concealment');
  }

  // Preserve a zero place while a carry crosses it in ordinary multiplication.
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const context = multiplicationEventsFor(105, 4);
    await openFirstCheckpoint(page, '105 × 4', 'guided');
    for (let index = 0; index < context.steps.length; index += 1) {
      if (index > 0) await page.getByRole('button', { name: 'Suivant', exact: true }).click();
      const step = context.steps[index];
      assert.equal(await page.locator(`[data-testid="multiplicand-row"] [data-position="${step.column}"]`).getAttribute('data-digit-value'), String(step.digit));
      await solveEventChecks(page, step, 4);
      if (step.column === 1) {
        assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-position="1"]').innerText(), '0');
        assert.equal(await page.locator('[data-testid="partial-product-0"] [data-position="1"]').innerText(), '2');
      }
    }
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '105 × 4 = 420');
    await page.close();
    console.log('PASS zero-place preservation and carry across zero in 105 × 4');
  }

  // Repeated struggle offers, but does not reveal, a demonstration. The student explicitly requests it;
  // the next smaller intensive checkpoints are answered independently.
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await openFirstCheckpoint(page, '126 × 5', 'guided');
    const input = page.getByLabel('Ta réponse');
    await input.fill('29');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.equal(await page.getByTestId('unified-feedback').isVisible(), true);
    await page.getByRole('button', { name: /Indice/ }).click();
    await page.getByRole('button', { name: /Indice/ }).click();
    await input.fill('29');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.equal(await page.getByTestId('show-guided-demonstration').isVisible(), true);
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), null);
    assert.doesNotMatch(await page.getByTestId('unified-teacher-text').innerText(), /\b30\b/, 'expected result must not leak before the explicit demonstration');
    await page.getByTestId('show-guided-demonstration').click();
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), '30');
    assert.equal(await page.getByTestId('guided-demonstration').isVisible(), true);
    await page.screenshot({ path: `${screenshotDir}/126x5-explicit-guided-demonstration-390px.png`, fullPage: true });
    await page.getByRole('button', { name: 'J’ai compris, continuer' }).click();
    assert.equal(await page.getByTestId('multiplication-assistance-mode').innerText(), 'Aide : Pas à pas');
    await solveEventChecks(page, multiplicationEventsFor(126, 5).steps[0], 5);
    assert.equal(await page.getByTestId('unified-checkpoint').count(), 0);
    await page.close();
    console.log('PASS explicit demonstration, progressive support and new intensive checks for 126 × 5');
  }

  // Complete a teaching example, try a distinct transfer item, and return to the original homework.
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await openFirstCheckpoint(page, '23 × 4', 'guided');
    await page.getByLabel('Ta réponse').fill('12');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    await page.getByLabel('Ta réponse').fill('9');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    await page.getByRole('button', { name: 'Suivant', exact: true }).click();
    await page.getByTestId('transfer-offer').getByRole('button', { name: 'Essayer un nouvel exemple' }).click();
    const transferExpression = await page.getByTestId('transfer-checkpoint').locator('h4').innerText();
    const match = transferExpression.match(/(\d+) × (\d+)/);
    assert(match);
    const transferResult = Number(match[1]) * Number(match[2]);
    assert.notEqual(transferResult, 23 * 4);
    assert.notEqual(transferResult, 44 * 9);
    await page.getByLabel('Résultat du nouvel exercice').fill('1');
    await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
    await page.getByRole('button', { name: /Indice/ }).click();
    await page.getByLabel('Résultat du nouvel exercice').fill(String(transferResult));
    await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
    assert.match(await page.getByTestId('transfer-feedback').innerText(), /avec une aide/);
    await page.getByRole('button', { name: 'Retourner à mon exercice original' }).click();
    assert.equal(await page.getByTestId('original-homework-returned').count(), 1);
    await page.close();
    console.log('PASS transfer collision protection, assisted classification and original-homework return');
  }

  // Keep a short video of an actual checkpoint interaction for each assistance mode in the CI artifact.
  for (const mode of ['independent', 'guided', 'intensive']) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', recordVideo: { dir: screenshotDir, size: { width: 1280, height: 900 } } });
    const page = await context.newPage();
    await openFirstCheckpoint(page, '126 × 5', mode);
    await page.screenshot({ path: `${screenshotDir}/126x5-${mode}-checkpoint-before-answer-1280px.png`, fullPage: true });
    await solveEventChecks(page, multiplicationEventsFor(126, 5).steps[0], 5);
    await page.screenshot({ path: `${screenshotDir}/126x5-${mode}-checkpoint-after-answer-1280px.png`, fullPage: true });
    await context.close();
    console.log(`PASS recorded video for ${mode} assistance mode`);
  }

} finally {
  await browser.close();
}
