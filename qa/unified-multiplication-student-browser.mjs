import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { completeGuidedJourney, pendingCheckpoint, resolveEvent, resolveOrientation } from './decision-journey/helper.mjs';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const screenshotDir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/multiplication-student-layout';
await fs.mkdir(screenshotDir, { recursive: true });
const authoredArtifacts = JSON.parse(await fs.readFile(new URL('./fixtures/stuwy_cm1_multiplications_batch_001.json', import.meta.url), 'utf8'));
const firstArtifact = authoredArtifacts.find(artifact => artifact.canonicalExample.expression === '23 × 4');
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
const openOptions = async page => {
  if (await page.getByTestId('unified-options-menu').count()) return;
  await page.getByRole('button', { name: 'Options de l’explication' }).click();
};
const replay = async page => {
  const visible = await page.getByRole('button', { name: 'Rejouer', exact: true }).isVisible().catch(() => false);
  if (visible) return page.getByRole('button', { name: 'Rejouer', exact: true }).click();
  await openOptions(page);
  await page.getByRole('menuitem', { name: 'Recommencer' }).click();
};
const advance = async page => {
  const continueButton = page.getByTestId('unified-primary-continue');
  if (await continueButton.isVisible().catch(() => false)) return continueButton.click();
  const visibleNext = await page.getByRole('button', { name: 'Suivant', exact: true }).isVisible().catch(() => false);
  if (visibleNext) return page.getByRole('button', { name: 'Suivant', exact: true }).click();
  await openOptions(page);
  await page.getByRole('menuitem', { name: 'Étape suivante' }).click();
};
const previous = async page => {
  const visiblePrevious = await page.getByRole('button', { name: 'Précédent', exact: true }).isVisible().catch(() => false);
  if (visiblePrevious) return page.getByRole('button', { name: 'Précédent', exact: true }).click();
  await openOptions(page);
  await page.getByRole('menuitem', { name: 'Étape précédente' }).click();
};
// Reaches the given column the way a learner does: any « which column / which line » decision is
// answered first, and a column the learner only watches is stepped through. A pending
// calculation or decision is never skipped.
const enterColumn = async (page, step) => {
  const board = page.getByTestId('unified-math-board');
  const decided = [];
  for (let guard = 0; guard < 5; guard += 1) {
    decided.push(...(await resolveOrientation(page)).map(item => item.target));
    if (await board.getAttribute('data-active-row') === String(step.row) && await board.getAttribute('data-active-column') === String(step.column)) return decided;
    assert.equal(await pendingCheckpoint(page), null, `a pending checkpoint must be answered before leaving the column (looking for row ${step.row}, column ${step.column})`);
    await advance(page);
  }
  assert.equal(await board.getAttribute('data-active-row'), String(step.row));
  assert.equal(await board.getAttribute('data-active-column'), String(step.column));
  return decided;
};
const sheetFits = page => page.evaluate(() => {
  const root = document.querySelector('[data-testid="unified-explain-tutor-session"]');
  const checkpoint = document.querySelector('[data-testid="unified-checkpoint"]');
  const submit = document.querySelector('[data-testid="unified-primary-submit"]')?.getBoundingClientRect();
  return { documentWidth: document.documentElement.scrollWidth, documentHeight: document.documentElement.scrollHeight, viewportWidth: innerWidth, viewportHeight: innerHeight, rootScrolls: root.scrollHeight > root.clientHeight, checkpointScrolls: checkpoint ? checkpoint.scrollHeight > checkpoint.clientHeight + 1 : false, submitBottom: submit?.bottom ?? null };
});
const nextEvent = async page => {
  const ready = await page.getByRole('menuitem', { name: 'Étape suivante' }).isEnabled().catch(() => false);
  if (!ready) return;
  await openOptions(page);
  await page.getByRole('menuitem', { name: 'Étape suivante' }).click();
};

try {
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [402, 720], [447, 900], [1280, 800], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/qa/unified-multiplication-student.html?expression=23%20%C3%97%204`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-explain-tutor-session').waitFor({ timeout: 60000 });
    await page.getByTestId('unified-intro-continue').click();
    await page.getByTestId('unified-checkpoint').waitFor({ timeout: 10000 });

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
      const bounds = ['[data-testid="unified-explain-tutor-session"]', '[data-testid="unified-teacher-text"]', '[data-testid="unified-math-board"]', '[data-testid="unified-checkpoint-question"]', '[data-testid="unified-answer-input"]', '[data-testid="unified-primary-submit"]', '[data-testid="unified-checkpoint"]']
        .map(selector => {
          const element = document.querySelector(selector);
          const rect = element?.getBoundingClientRect();
          return { selector, exists: Boolean(element), left: rect?.left ?? 0, right: rect?.right ?? 0, width: rect?.width ?? 0, scrollWidth: element?.scrollWidth ?? 0, clientWidth: element?.clientWidth ?? 0 };
        });
      const root = document.querySelector('[data-testid="unified-explain-tutor-session"]');
      const checkpoint = document.querySelector('[data-testid="unified-checkpoint"]');
      const buttons = [...document.querySelectorAll('[aria-label="Contrôles de l’explication"] button')].filter(button => getComputedStyle(button).display !== 'none').map(button => button.getBoundingClientRect().toJSON());
      const overlaps = buttons.flatMap((a, index) => buttons.slice(index + 1).filter(b => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)));
      return { bounds, overlaps, documentWidth: document.documentElement.scrollWidth, documentHeight: document.documentElement.scrollHeight, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight, rootScrollHeight: root?.scrollHeight, rootClientHeight: root?.clientHeight, checkpointScrollHeight: checkpoint?.scrollHeight, checkpointClientHeight: checkpoint?.clientHeight, boardScrollWidth: document.querySelector('[data-testid="multiplication-board-scroll-region"]')?.scrollWidth, boardClientWidth: document.querySelector('[data-testid="multiplication-board-scroll-region"]')?.clientWidth };
    });
    assert.equal(widthChecks.documentWidth, width, `document overflow at ${width}px`);
    assert.equal(widthChecks.documentHeight, height, `page must not vertically scroll at ${width}×${height}: ${JSON.stringify(widthChecks)}`);
    assert.equal(widthChecks.rootScrollHeight, widthChecks.rootClientHeight, `learning sheet must not scroll at ${width}×${height}`);
    assert.equal(widthChecks.checkpointScrollHeight <= widthChecks.checkpointClientHeight + 1, true, `checkpoint content must fit without inner scrolling at ${width}×${height}`);
    assert.equal(widthChecks.boardScrollWidth <= widthChecks.boardClientWidth, true, `board requires horizontal scrolling at ${width}px`);
    assert.deepEqual(widthChecks.overlaps, [], `controls overlap at ${width}px`);
    for (const item of widthChecks.bounds) {
      assert.equal(item.exists, true, `${item.selector} missing at ${width}px`);
      assert(item.left >= -1 && item.right <= width + 1, `${item.selector} clipped at ${width}px: ${JSON.stringify(item)}`);
    }
    if (width === 320 || width === 402) await page.screenshot({ path: `${screenshotDir}/student-checkpoint-${width}x${height}px.png`, fullPage: false });
    const checkpointBounds = await page.getByTestId('unified-checkpoint').boundingBox();
    const shellBounds = await page.getByTestId('explanation-modal-shell').boundingBox();
    assert(checkpointBounds && shellBounds && checkpointBounds.y >= shellBounds.y && checkpointBounds.y + checkpointBounds.height <= shellBounds.y + shellBounds.height, `checkpoint must remain reachable inside the modal at ${width}px`);
    if (width === 320 || width === 402) await page.screenshot({ path: `${screenshotDir}/student-response-controls-${width}x${height}px.png`, fullPage: false });

    await input.fill('11');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.equal(await page.getByTestId('unified-feedback').innerText(), firstArtifact.events.find(event => event.eventRef === 'multiplication:digit:row0:column0').remediation.tooLow);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.equal(await page.getByTestId('unified-hint').innerText(), firstArtifact.events.find(event => event.eventRef === 'multiplication:digit:row0:column0').hints[0]);
    await input.fill('12');
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    assert.match(await page.getByTestId('unified-feedback').innerText(), /^(Correct|Exact)/);
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), '12');
    // The learner now decides how 12 is written. The choices replace the number field and must fit
    // on the same screen as the board, without scrolling.
    await advance(page);
    const writeDecision = await pendingCheckpoint(page);
    assert.deepEqual([writeDecision.kind, writeDecision.target], ['decision', 'decision-write-result']);
    assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0, 'nothing is written before the learner decides');
    assert.equal(await page.locator('[data-testid="multiplication-carry-row"] [data-carry-value]').count(), 0, 'no carry is noted before the learner decides');
    const decisionFit = await sheetFits(page);
    assert.equal(decisionFit.documentWidth, width, `decision overflows horizontally at ${width}px`);
    assert.equal(decisionFit.documentHeight, height, `decision must not scroll the page at ${width}×${height}`);
    assert.equal(decisionFit.rootScrolls, false, `learning sheet must not scroll during a decision at ${width}×${height}`);
    assert.equal(decisionFit.checkpointScrolls, false, `choices and action must fit without inner scrolling at ${width}×${height}`);
    assert(decisionFit.submitBottom !== null && decisionFit.submitBottom <= height + 0.5, `Valider must stay on screen during a decision at ${width}×${height}`);
    if (width === 320 || width === 402) await page.screenshot({ path: `${screenshotDir}/student-decision-${width}x${height}px.png`, fullPage: false });
    const unitsDecisions = await resolveEvent(page);
    assert.deepEqual(unitsDecisions.map(answered => answered.target), ['decision-write-result']);
    assert.equal(await page.locator('[data-testid="partial-product-0"] [data-position="0"]').innerText(), '2');
    assert.equal(await page.locator('[data-testid="multiplication-carry-row"] [data-position="1"]').getAttribute('data-carry-value'), '1', 'the carried ten is noted above the tens once the decision is validated');
    await advance(page);
    assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-active-column'), '1');
    assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), null, 'the board does not announce the carry before the learner decides to add it');
    assert.notEqual(await page.locator('[data-testid="multiplication-carry-row"] [data-position="1"]').getAttribute('data-carry-kind'), 'incoming', 'the noted carry is not yet part of the calculation');
    assert.equal((await pendingCheckpoint(page)).target, 'multiplication-fact');
    await previous(page);
    assert.equal(await page.getByTestId('unified-checkpoint').count(), 0, 'back navigation preserves completed checkpoint state');
    await replay(page);
    assert.equal(await page.getByTestId('unified-checkpoint').count(), 0, 'replay returns to intro state');
    await page.getByTestId('unified-intro-continue').click();
    await page.getByTestId('unified-checkpoint').waitFor({ timeout: 10000 });
    const replayed = await completeGuidedJourney(page);
    assert.deepEqual(replayed, ['intermediate', 'decision-write-result', 'multiplication-fact', 'decision-missing-operation', 'carry-sum'], 'guided journey of 23 × 4 after replay');
    assert.equal(await page.getByTestId('unified-complete').count(), 1);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '23 × 4 = 92');
    await page.getByRole('button', { name: 'Retourner à mon exercice' }).click();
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
      await replay(page);
      await page.getByTestId('unified-intro-continue').click();
    await page.getByTestId('unified-checkpoint').waitFor({ timeout: 10000 });

      let carry = 0;
      for (let column = 0; column < operandDigits.length; column += 1) {
        const digit = operandDigits[column];
        const intermediate = digit * right + carry;
        const writtenDigit = intermediate % 10;
        const outgoingCarry = Math.floor(intermediate / 10);
        const eventRef = `multiplication:digit:row0:column${column}`;
        const authoredEvent = artifactEvents.get(eventRef);
        assert(authoredEvent, `${artifact.artifactId}: missing authored event ${eventRef}`);
        await enterColumn(page, { row: 0, column });
        const teacher = page.getByTestId('unified-teacher-text');
        const preAnswerTeacherText = await teacher.innerText();
        const preAnswerSource = await teacher.getAttribute('data-content-source');
        // The provenance label describes the sentence shown: approved authored text is labelled
        // as such, a sentence generated for a column with decisions is not.
        assert.equal((await page.getByTestId('teaching-content-provenance').innerText()).toLocaleLowerCase('fr'), preAnswerSource === 'external-validated' ? 'explication du professeur · contenu externe validé' : 'explication du professeur');
        if (preAnswerSource === 'external-validated') assert.equal(preAnswerTeacherText, authoredEvent.explanation, `${artifact.artifactId}: text labelled as approved content must be the approved text`);
        else assert.notEqual(preAnswerTeacherText, authoredEvent.explanation, `${artifact.artifactId}: authored explanation shown without its label at column ${column}`);
        assert.doesNotMatch(preAnswerTeacherText, new RegExp(`\\b${intermediate}\\b`), `${artifact.artifactId}: intermediate answer leaked through narration`);
        assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-active-digit="true"]').getAttribute('data-digit-value'), String(digit));
        assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-active-digit="true"]').getAttribute('data-position'), String(column));
        const name = `${artifact.artifactId}-${safeExpression}-column-${column}-${width}px`;
        if (carry > 0) {
          assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column}"]`).getAttribute('data-carry-value'), String(carry), 'the carry received from the previous column is noted above this column');
          assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column - 1}"][data-carry-value]`).count(), 0, 'consumed carry is removed from the prior column');
        }
        if (column === 0) assert.equal(await page.getByTestId('unified-checkpoint-question').innerText(), authoredEvent.question);
        assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), null, 'current answer remains concealed');
        assert.equal(await page.locator(`[data-testid="partial-product-0"] [data-position="${column}"]`).count() ? (await page.locator(`[data-testid="partial-product-0"] [data-position="${column}"]`).innerText()).trim() : '', '', 'the result digit of the column is not written before the response');
        await page.screenshot({ path: `${screenshotDir}/${name}-${column === 0 ? 'checkpoint-before' : 'carry-consumed-before-response'}.png`, fullPage: true });
        await page.getByRole('button', { name: /Indice/ }).click();
        assert.equal(await page.getByTestId('unified-hint').isVisible(), true);
        const answered = await resolveEvent(page);
        const decisions = answered.filter(item => item.kind === 'decision').map(item => item.target);
        const calculations = answered.filter(item => item.kind !== 'decision');
        assert.equal(calculations.at(-1).answer, String(intermediate), `${artifact.artifactId}: column ${column} total calculated by the learner`);
        if (carry > 0 && decisions.includes('decision-missing-operation')) assert.equal(calculations[0].answer, String(digit * right), 'the learner multiplies before deciding to add the carry');
        if (decisions.length === 0) {
          // A column without decisions: the approved explanation, which states the result, is released once the learner has answered.
          assert.equal(answered.at(-1).teacherText, authoredEvent.explanation, `${artifact.artifactId}: authored explanation released after response at column ${column}`);
          assert.equal(await teacher.getAttribute('data-content-source'), 'external-validated');
        } else {
          assert.notEqual(answered.at(-1).teacherText, authoredEvent.explanation, `${artifact.artifactId}: text written for one calculation per column is not used on a column with decisions`);
          assert.equal(await teacher.getAttribute('data-content-source'), 'engine-derived');
        }
        assert.match(await page.getByTestId('unified-feedback').innerText(), /^(Correct|Exact)/);
        assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), String(carry));
        if (carry > 0) assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column}"]`).getAttribute('data-carry-kind'), 'incoming');
        assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), String(intermediate));
        assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-written-digit'), String(writtenDigit));
        assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-outgoing-carry'), String(outgoingCarry));
        assert.equal(await page.locator(`[data-testid="partial-product-0"] [data-position="${column}"]`).innerText(), String(writtenDigit));
        await page.screenshot({ path: `${screenshotDir}/${name}-${column === 0 ? 'checkpoint-after' : 'carry-consumed'}.png`, fullPage: true });
        if (outgoingCarry > 0 && column + 1 < operandDigits.length) {
          assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column + 1}"]`).getAttribute('data-carry-value'), String(outgoingCarry));
        }
        carry = outgoingCarry;
        if (column + 1 < operandDigits.length) await advance(page);
      }

      const completion = artifactEvents.get('complete');
      assert(completion);
      await advance(page);
      assert.equal(await page.getByTestId('unified-teacher-text').innerText(), completion.explanation);
      assert.equal(await page.getByTestId('unified-teacher-text').getAttribute('data-content-source'), 'external-validated');
      assert.equal((await page.getByTestId('teaching-content-provenance').innerText()).toLocaleLowerCase('fr'), 'explication du professeur · contenu externe validé');
      assert.equal(await page.getByRole('button', { name: 'Retourner à mon exercice' }).isVisible(), true);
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
    await page.getByTestId('unified-intro-continue').click();
    await page.getByTestId('unified-checkpoint').waitFor({ timeout: 10000 });
    assert.equal((await page.getByTestId('multiplication-assistance-mode').innerText()).includes(mode === 'independent' ? 'Autonome' : mode === 'guided' ? 'Guidée' : 'Pas à pas'), true);
    await page.getByTestId('unified-primary-submit').waitFor({ timeout: 10000 });
    assert.equal(await page.getByTestId('unified-explain-tutor-session').getAttribute('data-auto-playing'), 'false', 'automatic playback must stop at a student checkpoint');
  };
  // Answers every calculation and decision of the column through the shared decision helper, which
  // also checks that no decision is hinted at in advance and that the board reacts only to
  // validated answers. Returns the answered checkpoints; the last one is continued.
  const solveEventChecks = async (page, step, useHint = false) => {
    const eventRef = `multiplication:digit:row${step.row}:column${step.column}`;
    const pending = await pendingCheckpoint(page);
    if (!pending) return [];
    assert.equal(pending.eventRef, eventRef);
    const answered = await resolveEvent(page, { useHint });
    const calculations = answered.filter(item => item.kind !== 'decision');
    if (calculations.length) assert.equal(calculations.at(-1).answer, String(step.intermediate), `${eventRef}: column total calculated by the learner`);
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), String(step.intermediate));
    assert.equal(await page.getByTestId('unified-math-board').getAttribute('data-incoming-carry'), String(step.incomingCarry));
    assert.equal(await page.locator(`[data-testid="partial-product-${step.row}"] [data-position="${step.resultPosition}"]`).innerText(), String(step.writtenDigit));
    await page.getByTestId('unified-primary-continue').click();
    return answered;
  };

  // All original authored drafts are rendered through each assistance mode in a synthetic session.
  for (const artifact of authoredArtifacts) {
    const expression = artifact.canonicalExample.expression;
    const [, leftText, rightText] = expression.match(/^(\d+) × (\d+)$/) ?? [];
    assert(leftText && rightText);
    for (const mode of ['independent', 'guided', 'intensive']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      await openFirstCheckpoint(page, expression, mode);
      assert.equal(await page.getByTestId('unified-checkpoint').getAttribute('data-event-ref'), 'multiplication:digit:row0:column0');
      assert.equal(await page.getByTestId('active-multiplication-calculation').count() ? await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate') : null, null, 'initial checkpoint answer must be concealed');
      assert.equal((await pendingCheckpoint(page)).target, mode === 'intensive' ? 'decision-start-column' : 'intermediate');
      const steps = multiplicationEventsFor(Number(leftText), Number(rightText)).steps;
      const asked = [];
      for (let column = 0; column < steps.length; column += 1) {
        const step = steps[column];
        await enterColumn(page, step);
        const authored = artifact.events.find(item => item.eventRef === `multiplication:digit:row${step.row}:column${step.column}`);
        const pending = await pendingCheckpoint(page);
        if (pending) {
          const teacher = page.getByTestId('unified-teacher-text');
          const source = await teacher.getAttribute('data-content-source');
          if (source === 'external-validated') assert.equal(await teacher.innerText(), authored.explanation, `${expression} ${mode}: labelled approved text is the approved text`);
          else assert.notEqual(await teacher.innerText(), authored.explanation, `${expression} ${mode}: authored text waits while the column has decisions`);
        }
        if (column === 0) await page.screenshot({ path: `${screenshotDir}/artifact-${leftText}x${rightText}-${mode}-first-event-390px.png`, fullPage: true });
        const answered = await solveEventChecks(page, step, true);
        asked.push(...answered.map(item => item.target));
        // Independent support asks one calculation, on a column without decisions: there the approved text is used.
        if (mode === 'independent' && column === 0) assert.deepEqual(answered.map(item => item.target), ['intermediate']);
      }
      if (mode === 'independent') assert.deepEqual(asked, ['intermediate'], `${expression}: independent support asks a single calculation`);
      else assert(asked.some(target => target.startsWith('decision')) || !steps.some(step => step.outgoingCarry > 0 || step.incomingCarry > 0), `${expression} ${mode}: the learner makes the procedural decisions (${asked.join(', ')})`);
      if (await page.getByTestId('unified-complete').count() === 0) await advance(page);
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
    const journey = [];
    for (let index = 0; index < context.steps.length; index += 1) {
      const step = context.steps[index];
      if (step.row === 1 && step.column === 0) assert.equal(await page.locator('[data-testid="partial-product-1"]').count(), 0, 'the second line is not started before the learner decides where it goes');
      journey.push(...await enterColumn(page, step));
      journey.push(...(await solveEventChecks(page, step, true)).map(item => item.target));
      if (step.row === 1 && step.column === 1) {
        assert.equal(await page.locator('[data-testid="partial-product-1"]').count(), 1);
        // 24 × 1 ten = 240: the line starts in the tens column and keeps its placeholder zero.
        assert.equal((await page.locator('[data-testid="partial-product-1"]').innerText()).replace(/\s+/g, ''), '+240');
        assert.equal(await page.locator('[data-testid="partial-product-1"] [data-shift-zero="true"]').getAttribute('data-place-value'), 'unités');
      }
    }
    assert(journey.includes('decision-row-shift'), `the learner decides where the second line starts: ${journey.join(', ')}`);
    assert(journey.includes('decision-completion'), `the learner decides to add the lines: ${journey.join(', ')}`);
    const sumSteps = context.sums;
    const sum = page.getByTestId('active-multiplication-sum');
    for (let index = 0; index < sumSteps.length; index += 1) {
      const step = sumSteps[index];
      for (let guard = 0; guard < 5; guard += 1) {
        journey.push(...(await resolveOrientation(page)).map(item => `sum:${item.target}`));
        if (await sum.count() && await sum.getAttribute('data-column') === String(step.column)) break;
        assert.equal(await pendingCheckpoint(page), null, 'a pending checkpoint must be answered before leaving the column');
        await advance(page);
      }
      assert.equal(await sum.getAttribute('data-column'), String(step.column));
      const pending = await pendingCheckpoint(page);
      if (pending) {
        assert.equal(pending.eventRef, `multiplication:sum:column${step.column}`);
        assert.equal(await sum.getAttribute('data-total'), null, 'current partial-product sum remains concealed');
        assert.equal(await page.locator(`[data-testid="final-total"] [data-position="${step.column}"][data-total-digit]`).count(), 0, 'the total digit is not written before the response');
        const answered = await resolveEvent(page, { useHint: true });
        const calculations = answered.filter(item => item.kind !== 'decision');
        assert.equal(calculations.at(-1).answer, String(step.total), `sum column ${step.column}: total calculated by the learner`);
        journey.push(...answered.map(item => `sum:${item.target}`));
      }
      assert.equal(await sum.getAttribute('data-total'), String(step.total));
      assert.equal(await sum.getAttribute('data-written-digit'), String(step.writtenDigit));
      assert.equal(await page.locator(`[data-testid="final-total"] [data-position="${step.column}"]`).innerText(), String(step.writtenDigit));
      if (step.outgoingCarry > 0) assert.equal(await page.locator(`[data-testid="addition-carry-row"] [data-position="${step.column + 1}"]`).getAttribute('data-carry-value'), String(step.outgoingCarry));
      if (index === 1) await page.screenshot({ path: `${screenshotDir}/24x13-partial-product-addition-carry-447px.png`, fullPage: true });
      if (await page.getByTestId('unified-primary-continue').count()) await page.getByTestId('unified-primary-continue').click();
    }
    assert(journey.includes('sum:decision-start-column'), `the learner chooses where the addition starts: ${journey.join(', ')}`);
    if (await page.getByTestId('unified-complete').count() === 0 && await page.getByTestId('active-multiplication-sum').count() === 0) await advance(page);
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
      const step = context.steps[index];
      await enterColumn(page, step);
      assert.equal(await page.locator(`[data-testid="multiplicand-row"] [data-position="${step.column}"]`).getAttribute('data-digit-value'), String(step.digit));
      const answered = await solveEventChecks(page, step);
      if (!answered.length) await advance(page);
      if (step.column === 1) {
        assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-position="1"]').innerText(), '0');
        assert.equal(await page.locator('[data-testid="partial-product-0"] [data-position="1"]').innerText(), '2');
      }
    }
    if (await page.getByTestId('unified-complete').count() === 0) await advance(page);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '105 × 4 = 420');
    await page.close();
    console.log('PASS zero-place preservation and carry across zero in 105 × 4');
  }

  // Repeated struggle offers, but does not reveal, a demonstration. After requesting it,
  // the student can continue through the remaining columns without forced micro-checkpoints.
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
    assert.match(await page.getByTestId('unified-checkpoint-expression').innerText(), /= \?$/);
    assert.doesNotMatch(await page.getByTestId('unified-teacher-text').innerText(), /\b30\b/, 'expected result must not leak before the explicit demonstration');
    await page.getByTestId('show-guided-demonstration').click();
    assert.equal(await page.getByTestId('active-multiplication-calculation').getAttribute('data-intermediate'), '30');
    assert.equal(await page.getByTestId('guided-demonstration').isVisible(), true);
    await page.screenshot({ path: `${screenshotDir}/126x5-explicit-guided-demonstration-390px.png`, fullPage: true });
    await page.getByRole('button', { name: 'J’ai compris, continuer' }).click();
    assert.match(await page.getByTestId('multiplication-assistance-mode').innerText(), /Pas à pas/);
    // Complete guidance from here on: the learner makes every remaining decision.
    const remaining = await completeGuidedJourney(page);
    assert(remaining.includes('decision-next-step') && remaining.includes('decision-missing-operation'), `complete guidance asks the remaining decisions: ${remaining.join(', ')}`);
    assert.equal(await page.getByTestId('unified-complete').count(), 1);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '126 × 5 = 630');
    await page.close();
    console.log('PASS explicit demonstration, progressive support and new intensive checks for 126 × 5');
  }

  // Complete a teaching example, try a distinct transfer item, and return to the original homework.
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await openFirstCheckpoint(page, '23 × 4', 'guided');
    assert.deepEqual(await completeGuidedJourney(page), ['intermediate', 'decision-write-result', 'multiplication-fact', 'decision-missing-operation', 'carry-sum']);
    await page.getByRole('button', { name: 'Essayer seul', exact: true }).click();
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
    await page.getByRole('button', { name: 'Retourner à mon exercice' }).click();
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
    await resolveOrientation(page);
    await solveEventChecks(page, multiplicationEventsFor(126, 5).steps[0]);
    await page.screenshot({ path: `${screenshotDir}/126x5-${mode}-checkpoint-after-answer-1280px.png`, fullPage: true });
    await context.close();
    console.log(`PASS recorded video for ${mode} assistance mode`);
  }

} finally {
  await browser.close();
}
