// Decision-based guided multiplication: complete browser acceptance.
// Provider-free: synthetic learner sessions only, no account, no AI call, no database write.
// Needs the Tutor entry server (qa/tutor-entry.vite.config.ts), which also serves the student layout page.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { answerCheckpoint, assertDecisionPresentation, assertStudentTurn, boardSnapshot, chooseOption, completeGuidedJourney, correctLabel, decisionContext, optionLabels, readCheckpoint, resolveOrientation } from './decision-journey/helper.mjs';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8090';
const output = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/decision-journey';
const videos = path.join(output, 'videos');
await fs.mkdir(videos, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
const errors = [];
const shot = (page, name) => page.screenshot({ path: path.join(output, `${name}.png`) });
const session = page => page.getByTestId('unified-explain-tutor-session');
const evidence = page => session(page).getAttribute('data-synthetic-evidence');
const mode = page => session(page).getAttribute('data-assistance-mode');

async function openStudent(expression, assistance, { width = 402, height = 720, dark = false, reducedMotion = 'reduce', context: contextOptions = {} } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion, colorScheme: dark ? 'dark' : 'light', ...contextOptions });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`${expression}: ${error.message}`));
  await page.goto(`${base}/qa/unified-multiplication-student.html?expression=${encodeURIComponent(expression)}&assistance=${assistance}`, { waitUntil: 'domcontentloaded' });
  await session(page).waitFor({ timeout: 60000 });
  // The app follows the `dark` class on the root element (Tailwind class strategy).
  if (dark) await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.getByTestId('unified-intro-continue').click();
  await page.getByTestId('unified-checkpoint').waitFor({ timeout: 15000 });
  return page;
}

async function openTutor(flow, { width, height, record = false }) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...(record ? { recordVideo: { dir: videos, size: { width, height } } } : {}) });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`tutor ${flow}: ${error.message}`));
  await page.goto(`${base}/qa/tutor-entry.html?flow=${flow}&answer=4`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: flow === 'simple' ? "Afficher l'explication" : 'Explication question a' }).click();
  await session(page).waitFor({ timeout: 15000 });
  await page.getByTestId('unified-intro-continue').click();
  await page.getByTestId('unified-checkpoint').waitFor({ timeout: 15000 });
  return page;
}

/** A learner who needs complete guidance: one wrong choice on the first decision keeps full support for the whole calculation. */
async function struggleOnFirstDecision(page, wrongLabel, expectedFeedback) {
  const checkpoint = await readCheckpoint(page);
  assert.equal(checkpoint.kind, 'decision');
  const before = await assertDecisionPresentation(page, checkpoint);
  await chooseOption(page, wrongLabel);
  assert.match(await page.getByTestId('unified-feedback').innerText(), expectedFeedback);
  assert.doesNotMatch(await page.getByTestId('unified-feedback').innerText(), /^(Exact|Correct|Bravo)/);
  assert.equal(await page.getByTestId('unified-primary-continue').count(), 0, 'a wrong decision cannot be continued');
  assert.deepEqual(await boardSnapshot(page), before, 'a wrong decision changes nothing on the board');
  assert.equal(await evidence(page), 'incorrect_attempt:incorrect:procedural_decision');
  assert.equal(await page.getByTestId('unified-decision-option').filter({ hasText: wrongLabel }).locator('input').isDisabled(), true, 'a tried option cannot be chosen again');
}

/** Keep the mathematics visible and ensure every answer control is reachable, scrolling the answer card when needed. */
async function assertDecisionVisible(page, label) {
  try { await measureDecisionVisible(page, label); }
  catch (error) { await shot(page, `failure-${label.replace(/[^\w×-]+/g, '-')}`); throw error; }
}

async function measureDecisionVisible(page, label) {
  const result = await page.evaluate(() => {
    const rect = element => { const box = element.getBoundingClientRect(); return { x: box.x, y: box.y, right: box.right, bottom: box.bottom, width: box.width, height: box.height }; };
    const one = testId => { const element = document.querySelector(`[data-testid="${testId}"]`); return element ? rect(element) : null; };
    return {
      viewport: [innerWidth, innerHeight],
      document: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      // In the Tutor the lesson is a sheet over the homework page, which is locked while the sheet is open.
      pageLocked: getComputedStyle(document.documentElement).overflowY === 'hidden',
      sheet: one('unified-explain-tutor-session'),
      teacher: one('unified-teacher-text'), board: one('unified-math-board'), question: one('unified-checkpoint-question'), submit: one('unified-primary-submit'), hint: one('unified-hint-button'),
      options: [...document.querySelectorAll('[data-testid="unified-decision-option"]')].map(element => ({ ...rect(element), tried: element.getAttribute('data-tried') === 'true' })),
      boardCells: [...document.querySelectorAll('[data-testid="unified-math-board"] [data-position]')].filter(cell => cell.getBoundingClientRect().height > 0 && cell.textContent.trim() !== '').map(rect),
      checkpointScroll: (() => {
        const element = document.querySelector('[data-testid="unified-checkpoint"]');
        return { scroll: element.scrollHeight, client: element.clientHeight, overflowY: getComputedStyle(element).overflowY };
      })(),
    };
  });
  const [width, height] = result.viewport;
  assert.equal(result.document[0], width, `${label}: horizontal overflow`);
  assert(result.pageLocked || result.document[1] <= height, `${label}: the page scrolls vertically (${result.document[1]} > ${height})`);
  if (result.checkpointScroll.scroll > result.checkpointScroll.client + 1) {
    assert(['auto', 'scroll'].includes(result.checkpointScroll.overflowY), `${label}: answer card content is not scrollable (${JSON.stringify(result.checkpointScroll)})`);
  }
  const inside = (box, name) => { assert(box, `${label}: ${name} is not rendered`); assert(box.height > 0 && box.x >= -0.5 && box.y >= -0.5 && box.right <= width + 0.5 && box.bottom <= height + 0.5, `${label}: ${name} is outside the viewport ${JSON.stringify(box)}`); };
  inside(result.sheet, 'lesson sheet'); inside(result.teacher, 'teacher text'); inside(result.board, 'board');
  result.options.forEach((box, index) => { assert(box.height > 0, `${label}: option ${index + 1} is not rendered`); if (!box.tried) assert(box.height >= 40, `${label}: option ${index + 1} is shorter than a touch target`); });
  result.boardCells.forEach((box, index) => inside(box, `board digit ${index + 1}`));
  assert(result.submit.height >= 44, `${label}: Valider is shorter than 44px`);
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 1;
  for (const option of result.options) assert(!overlap(option, result.board), `${label}: the board covers a choice`);
  assert(!overlap(result.submit, result.board), `${label}: the board covers the primary action`);

  const card = page.getByTestId('unified-checkpoint');
  const controls = [
    page.getByTestId('unified-checkpoint-question'),
    ...Array.from({ length: result.options.length }, (_, index) => page.getByTestId('unified-decision-option').nth(index)),
    page.getByTestId('unified-primary-submit'),
    page.getByTestId('unified-hint-button'),
  ];
  for (const control of controls) {
    await control.scrollIntoViewIfNeeded();
    const reachable = await control.evaluate(element => {
      const container = element.closest('[data-testid="unified-checkpoint"]');
      const rect = element.getBoundingClientRect();
      const bounds = container?.getBoundingClientRect();
      if (!container || !bounds) return false;
      const top = bounds.top + container.clientTop;
      const bottom = top + container.clientHeight;
      const x = Math.max(0, Math.min(innerWidth - 1, rect.left + rect.width / 2));
      const y = Math.max(0, Math.min(innerHeight - 1, rect.top + rect.height / 2));
      const hit = document.elementFromPoint(x, y);
      return rect.width > 0 && rect.height > 0 && rect.left >= -1 && rect.right <= innerWidth + 1 &&
        rect.top >= -1 && rect.bottom <= innerHeight + 1 && rect.top >= top - 1 && rect.bottom <= bottom + 1 &&
        Boolean(hit && (element === hit || element.contains(hit) || hit.contains(element)));
    });
    assert(reachable, `${label}: answer control is not reachable by scrolling`);
  }
  assert.equal(await page.evaluate(() => scrollY), 0, `${label}: background page scrolled while using the answer card`);
  await card.evaluate(element => { element.scrollTop = 0; });
}

const luminance = ([r, g, b]) => { const channel = value => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b); };
async function assertReadable(page, label) {
  const samples = await page.evaluate(() => {
    const parse = color => (color.match(/[\d.]+/g) || []).map(Number);
    const background = element => { for (let node = element; node; node = node.parentElement) { const value = parse(getComputedStyle(node).backgroundColor); if (value.length >= 3 && (value[3] === undefined || value[3] > 0.5)) return value.slice(0, 3); } return [255, 255, 255]; };
    const targets = ['[data-testid="unified-teacher-text"]', '[data-testid="unified-checkpoint-question"]', '[data-testid="unified-decision-option"] span', '[data-testid="multiplicand-row"] [data-digit-value]', '[data-testid="unified-lesson-title"]'];
    return targets.map(selector => { const element = document.querySelector(selector); return { selector, color: parse(getComputedStyle(element).color).slice(0, 3), background: background(element) }; });
  });
  for (const sample of samples) {
    const [a, b] = [luminance(sample.color), luminance(sample.background)].sort((x, y) => y - x);
    assert((a + 0.05) / (b + 0.05) >= 4.5, `${label}: insufficient contrast for ${sample.selector}: ${JSON.stringify(sample)}`);
  }
}

try {
  // 1 — Reference journey 33 × 4, steps A to I, answered partly on the board itself.
  {
    const page = await openStudent('33 × 4', 'intensive', { width: 402, height: 720 });
    const checkpoint = await readCheckpoint(page);
    assert.equal(checkpoint.target, 'decision-start-column');
    await assertStudentTurn(page, 'start column');
    const before = await assertDecisionPresentation(page, checkpoint);
    assert.deepEqual((await optionLabels(page)).sort(), ['Les dizaines.', 'Les unités.', 'Peu importe.']);
    await assertDecisionVisible(page, '33 × 4 start column 402×720');
    const targets = page.getByTestId('board-column-target');
    assert.equal(await targets.count(), 2, 'units and tens can be chosen on the board');
    for (const box of await targets.evaluateAll(buttons => buttons.map(button => { const rect = button.getBoundingClientRect(); return [rect.width, rect.height]; }))) assert(box[0] >= 44 && box[1] >= 44, `column target is smaller than 44px: ${box}`);
    await shot(page, 'reference-33x4-01-start-column');
    // Wrong column, chosen on the board: it is only a proposal, never the validated active column.
    await page.getByRole('button', { name: 'Choisir la colonne des dizaines' }).click();
    assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-column-proposed="true"]').getAttribute('data-place-value'), 'dizaines');
    assert.equal(await page.locator('[data-testid="unified-math-board"] [data-active-digit="true"]').count(), 0, 'a proposed column is not the active column');
    assert.equal(await page.getByTestId('unified-decision-option').filter({ hasText: 'Les dizaines.' }).locator('input').isChecked(), true, 'the board and the listed choices share one answer');
    await shot(page, 'reference-33x4-02-column-proposed');
    await page.getByTestId('unified-primary-submit').click();
    assert.match(await page.getByTestId('unified-feedback').innerText(), /vers quelle colonne part-elle/);
    assert.equal(await evidence(page), 'incorrect_attempt:incorrect:procedural_decision');
    assert.equal(await page.locator('[data-testid="unified-math-board"] [data-active-digit="true"]').count(), 0);
    assert.equal(await page.getByRole('button', { name: /Choisir la colonne des dizaines/ }).isDisabled(), true, 'a rejected column cannot be proposed again');
    assert.deepEqual({ ...(await boardSnapshot(page)), proposedColumns: 0 }, { ...before, proposedColumns: 0 });
    // Correct column, also on the board.
    await page.getByRole('button', { name: 'Choisir la colonne des unités' }).click();
    assert.equal(await page.locator('[data-testid="unified-math-board"] [data-active-digit="true"]').count(), 0, 'still a proposal until validated');
    await page.getByTestId('unified-primary-submit').click();
    assert.equal(await page.getByTestId('unified-feedback').innerText(), 'Exact ! On commence par les unités, à droite.');
    assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-active-digit="true"]').getAttribute('data-place-value'), 'unités');
    assert.equal(await page.getByTestId('board-column-target').count(), 0, 'the selection targets leave once the decision is validated');
    assert.equal(await evidence(page), 'assisted_success:assisted:procedural_decision', 'a decision corrected after an error is assisted, recorded once');
    await shot(page, 'reference-33x4-03-units-validated');
    await page.getByTestId('unified-primary-continue').click();
    const facts = [];
    const visited = ['decision-start-column', ...await completeGuidedJourney(page, {
      before: async checkpoint => {
        if (checkpoint.kind === 'decision') { await shot(page, `reference-33x4-${String(facts.length + 4).padStart(2, '0')}-${checkpoint.target}`); await assertDecisionVisible(page, `33 × 4 ${checkpoint.target}`); }
        if (checkpoint.target === 'multiplication-fact') {
          for (const testId of ['unified-teacher-text', 'unified-checkpoint-question', 'unified-checkpoint-expression', 'unified-lesson-title']) assert.doesNotMatch(await page.getByTestId(testId).textContent(), /retenue|\+/i, `step E must not announce the carry (${testId})`);
        }
        facts.push(checkpoint.target);
      },
      after: async answered => {
        assert.equal(await evidence(page), answered.kind === 'decision' ? 'correct_attempt:correct:procedural_decision' : 'independent_success:independent:numerical_calculation', `${answered.target}: an unaided decision is a correct attempt, never independent mastery`);
      },
    })];
    assert.deepEqual(visited, ['decision-start-column', 'intermediate', 'decision-write-result', 'decision-next-step', 'multiplication-fact', 'decision-missing-operation', 'carry-sum', 'decision-write-result', 'decision-completion']);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '33 × 4 = 132');
    assert.equal(await mode(page), 'intensive', 'a learner who struggled keeps complete guidance');
    await shot(page, 'reference-33x4-10-complete');
    await page.context().close();
    console.log('PASS reference journey A–I for 33 × 4, column chosen on the board, evidence classified');
  }

  // 2 — Multi-digit multipliers with complete guidance: new line, shift, adding the lines, final result.
  const multiDigit = {
    '24 × 13': ['decision-start-column', 'intermediate', 'decision-write-result', 'decision-next-step', 'multiplication-fact', 'decision-missing-operation', 'carry-sum', 'decision-next-step', 'decision-row-shift', 'intermediate', 'decision-next-step', 'intermediate', 'decision-completion', 'decision-start-column', 'addition-total', 'decision-next-step', 'addition-total', 'decision-write-result', 'addition-fact', 'decision-missing-operation', 'carry-sum', 'decision-completion'],
    '206 × 14': ['decision-start-column', 'intermediate', 'decision-write-result', 'decision-next-step', 'multiplication-fact', 'decision-missing-operation', 'carry-sum', 'decision-next-step', 'intermediate', 'decision-next-step', 'decision-row-shift', 'intermediate', 'decision-next-step', 'intermediate', 'decision-next-step', 'intermediate', 'decision-completion', 'decision-start-column', 'addition-total', 'decision-next-step', 'addition-total', 'addition-total', 'addition-total', 'decision-completion'],
  };
  for (const [expression, expected] of Object.entries(multiDigit)) {
    const [left, right] = expression.split(' × ').map(Number);
    const page = await openStudent(expression, 'intensive', { width: 390, height: 844 });
    await struggleOnFirstDecision(page, 'Peu importe.', /L’ordre compte/);
    const name = expression.replace(/\s/g, '').replace('×', 'x');
    const visited = await completeGuidedJourney(page, {
      before: async (checkpoint, index) => {
        if (checkpoint.kind !== 'decision') return;
        await assertDecisionVisible(page, `${expression} ${checkpoint.target} #${index}`);
        if (checkpoint.target === 'decision-row-shift') {
          assert.equal(await page.locator('[data-testid="partial-product-1"]').count(), 0, 'the new line is not written before the learner decides where it goes');
          await shot(page, `${name}-row-shift-decision`);
        }
        if (checkpoint.eventRef.includes(':sum:') && ['decision-write-result', 'decision-missing-operation', 'decision-start-column'].includes(checkpoint.target)) await shot(page, `${name}-sum-${checkpoint.target}`);
        if (checkpoint.target === 'decision-completion' && !checkpoint.eventRef.includes(':sum:')) {
          assert.equal(await page.getByTestId('final-total').count(), 0, 'no total is shown before the learner decides to add the lines');
          await shot(page, `${name}-add-the-lines-decision`);
        }
      },
      after: async answered => {
        if (answered.target === 'decision-row-shift') {
          assert.equal(await page.locator('[data-testid="partial-product-1"] [data-shift-zero="true"]').count(), 1, 'the shifted line opens with a zero in the units column');
          assert.equal(await page.locator('[data-testid="partial-product-1"] [data-shift-zero="true"]').getAttribute('data-place-value'), 'unités');
          await shot(page, `${name}-row-shift-validated`);
        }
      },
    });
    assert.deepEqual(visited, expected, `${expression}: decision journey`);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), `${expression} = ${left * right}`);
    assert.equal((await page.getByTestId('final-total').innerText()).replace(/\s+/g, ''), String(left * right));
    await shot(page, `${name}-complete`);
    await page.context().close();
    console.log(`PASS ${expression}: new line, shift, addition of the lines and completion decided by the learner`);
  }

  // 2b — One-digit multipliers with complete guidance: reference examples, no carry, a zero inside
  // the number, and carries on every column. Every written digit and carry is checked on the board.
  for (const [expression, { carries }] of Object.entries({ '47 × 3': { carries: true }, '126 × 5': { carries: true }, '23 × 3': { carries: false }, '105 × 4': { carries: true }, '999 × 9': { carries: true } })) {
    const [left, right] = expression.split(' × ').map(Number);
    const digits = String(left).split('').reverse().map(Number);
    const page = await openStudent(expression, 'intensive', { width: 402, height: 720 });
    await struggleOnFirstDecision(page, 'Peu importe.', /L’ordre compte/);
    const visited = await completeGuidedJourney(page, {
      before: async checkpoint => {
        if (checkpoint.kind === 'decision') await assertDecisionVisible(page, `${expression} ${checkpoint.target}`);
      },
      after: async answered => {
        if (answered.target !== 'decision-write-result') return;
        // The board writes exactly the digit the validated decision earned, and notes the carry above the next column.
        const column = Number(answered.eventRef.match(/column(\d+)$/)[1]);
        let carry = 0; let total = 0;
        for (let position = 0; position <= column; position += 1) { total = digits[position] * right + carry; carry = Math.floor(total / 10); }
        assert.equal(await page.locator(`[data-testid="partial-product-0"] [data-result-position="${column}"]`).innerText(), String(total % 10), `${expression}: digit written in column ${column}`);
        if (column + 1 < digits.length) assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${column + 1}"]`).getAttribute('data-carry-value'), String(carry), `${expression}: carry noted above column ${column + 1}`);
      },
    });
    assert.equal(visited.includes('decision-write-result'), carries, `${expression}: ${visited.join(', ')}`);
    assert.equal(visited.includes('decision-missing-operation'), carries && digits.length > 1, `${expression}: ${visited.join(', ')}`);
    assert.equal(visited.filter(target => target === 'decision-next-step').length, digits.length - 1, `${expression}: the learner names every change of column`);
    assert.equal(visited.at(-1), 'decision-completion', `${expression}: the learner decides that the calculation is finished`);
    assert.equal((await page.getByTestId('partial-product-0').innerText()).replace(/\D/g, ''), String(left * right), `${expression}: digits written on the result line`);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), `${expression} = ${left * right}`);
    assert.equal(await mode(page), 'intensive');
    await shot(page, `${expression.replace(/\s/g, '').replace('×', 'x')}-complete`);
    await page.context().close();
    console.log(`PASS ${expression}: complete guided journey, ${visited.filter(target => target.startsWith('decision')).length} decisions, digits and carries checked`);
  }

  // 2c — Help on the way (47 × 3): numeric keypad, wrong decision, hint and visual help. None of them resolves the decision.
  for (const [width, height] of [[402, 720], [1280, 800]]) {
    const page = await openStudent('47 × 3', 'intensive', { width, height });
    await resolveOrientation(page);
    assert.equal((await readCheckpoint(page)).target, 'intermediate');
    await page.getByTestId('toggle-numeric-keypad').click();
    await page.getByTestId('unified-numeric-keypad').waitFor();
    await page.getByRole('button', { name: 'Saisir 2', exact: true }).click();
    await page.getByRole('button', { name: 'Saisir 1', exact: true }).click();
    assert.equal(await page.getByLabel('Ta réponse').inputValue(), '21');
    await shot(page, `help-${width}x${height}-01-keypad`);
    await page.getByTestId('unified-primary-submit').click();
    assert.equal(await page.getByTestId('unified-feedback').innerText(), 'Exact ! 7 × 3 = 21.');
    await page.getByTestId('unified-primary-continue').click();
    const decision = await readCheckpoint(page);
    assert.equal(decision.target, 'decision-write-result');
    const before = await assertDecisionPresentation(page, decision);
    const labels = await optionLabels(page);
    const correct = correctLabel(decision.target, await decisionContext(page), labels);
    const wrong = labels.find(label => label.startsWith('J’écris 21 dans'));
    assert(wrong, `expected the « write both digits » distractor: ${labels.join(' | ')}`);
    await chooseOption(page, wrong);
    const remediation = await page.getByTestId('unified-feedback').innerText();
    assert.equal(remediation, 'Combien de chiffres peut-on écrire dans une seule colonne du résultat ?');
    assert(!remediation.includes(correct), 'remediation never contains the expected choice');
    await page.getByTestId('unified-hint-button').click();
    const hint = await page.getByTestId('unified-hint').innerText();
    assert(hint.trim() && !hint.includes(correct), `the hint supports the decision without giving it: ${hint}`);
    assert.deepEqual(await boardSnapshot(page), before, 'a wrong decision and a hint change nothing on the board');
    await shot(page, `help-${width}x${height}-02-wrong-decision-and-hint`);
    await page.getByTestId('request-multiplication-visual-help').click();
    await page.getByTestId('place-value-exchange').waitFor();
    assert.equal(await page.getByTestId('exchange-total').innerText(), 'Tu as 21 unités à écrire.');
    await shot(page, `help-${width}x${height}-03-visual-help`);
    for (let exchange = 0; exchange < 2; exchange += 1) await page.getByRole('button', { name: /^Échanger 10 unités/ }).click();
    await page.getByRole('button', { name: 'Continuer avec la retenue' }).click();
    assert.equal(await page.getByTestId('unified-feedback').innerText(), 'Aide terminée. Regarde les choix et décide à nouveau.');
    assert.equal(await page.getByTestId('unified-primary-continue').count(), 0, 'the visual help does not validate the decision');
    assert.equal((await boardSnapshot(page)).written, before.written, 'the visual help writes nothing on the board');
    await chooseOption(page, correct);
    assert.match(await page.getByTestId('unified-feedback').innerText(), /^Exact ! 21 unités, c’est 2 dizaines et 1 unité\./);
    assert.equal(await evidence(page), 'assisted_success:assisted:procedural_decision', 'a decision reached with help is assisted, never independent');
    assert.equal(await page.locator('[data-testid="partial-product-0"] [data-result-position="0"]').innerText(), '1');
    assert.equal(await page.locator('[data-testid="multiplication-carry-row"] [data-position="1"]').getAttribute('data-carry-value'), '2');
    await shot(page, `help-${width}x${height}-04-board-reacts`);
    await page.getByTestId('unified-primary-continue').click();
    await completeGuidedJourney(page);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '47 × 3 = 141');
    await page.context().close();
    console.log(`PASS help at ${width}×${height}: keypad, contextual remediation, hint and visual help support the decision without resolving it`);
  }

  // 3 — Zeros, multiple carries, equal written/carry digits and a carry left after the last column (guided support).
  for (const [expression, mustVisit] of [['242 × 46', ['decision-row-shift', 'decision-completion']], ['95 × 11', ['decision-final-carry']], ['99 × 99', ['decision-row-shift']], ['105 × 20', ['decision-row-shift']], ['37 × 33', ['decision-write-result']]]) {
    const [left, right] = expression.split(' × ').map(Number);
    const page = await openStudent(expression, 'guided', { width: 375, height: 667 });
    const modes = [];
    const visited = await completeGuidedJourney(page, { before: async checkpoint => { modes.push(await mode(page)); if (checkpoint.kind === 'decision') await assertDecisionVisible(page, `${expression} ${checkpoint.target}`); } });
    for (const target of mustVisit) assert(visited.includes(target), `${expression}: ${target} was not asked (${visited.join(', ')})`);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), `${expression} = ${left * right}`);
    // Guided support is reduced only once the learner made every kind of decision this calculation
    // needs without help, after at least two unaided decisions and two unaided calculations.
    assert.equal(modes[0], 'guided');
    assert(!modes.includes('intensive'), `${expression}: a flawless learner never receives more help`);
    const reducedAt = modes.indexOf('independent');
    if (reducedAt !== -1) {
      const earlier = visited.slice(0, reducedAt);
      assert(earlier.filter(target => target.startsWith('decision')).length >= 2 && earlier.filter(target => !target.startsWith('decision')).length >= 2, `${expression}: support was reduced too early (${earlier.join(', ')})`);
      const unseen = visited.slice(reducedAt).filter(target => target.startsWith('decision') && !earlier.includes(target));
      assert.deepEqual(unseen, [], `${expression}: support was reduced before these decisions were made unaided`);
    }
    await page.context().close();
    console.log(`PASS ${expression}: ${visited.filter(target => target.startsWith('decision')).length} decisions, result ${left * right}`);
  }

  // 4 — Exhausting the choices is explained, not rewarded: assisted, with conceptual remediation.
  {
    const page = await openStudent('33 × 4', 'guided', { width: 402, height: 720 });
    await answerCheckpoint(page, await readCheckpoint(page));
    await page.getByTestId('unified-primary-continue').click();
    const checkpoint = await readCheckpoint(page);
    assert.equal(checkpoint.target, 'decision-write-result');
    const before = await boardSnapshot(page);
    await chooseOption(page, 'J’écris 12 dans la colonne des unités.');
    assert.equal(await page.getByTestId('unified-feedback').innerText(), 'Combien de chiffres peut-on écrire dans une seule colonne du résultat ?');
    assert.equal(await page.getByTestId('guided-demonstration').count(), 0);
    await shot(page, 'exhausted-01-first-wrong-choice');
    await chooseOption(page, 'J’écris 1 et je retiens 2.');
    // Only the correct option is left: it is explained instead of being found by elimination.
    await page.getByTestId('guided-demonstration').waitFor();
    assert.equal(await page.getByTestId('unified-decision-option').count(), 0, 'the last option is not offered for an elimination click');
    assert.equal(await page.getByTestId('unified-primary-continue').count(), 0);
    assert.match(await page.getByTestId('guided-demonstration').innerText(), /12 unités, c’est 1 dizaine et 2 unités/);
    assert.equal(await session(page).getAttribute('data-presentation-state'), 'observe');
    assert.equal(await page.getByTestId('unified-turn-label').textContent(), 'Regardons ensemble');
    assert.equal(await evidence(page), 'demonstration_viewed:demonstration:procedural_decision');
    await shot(page, 'exhausted-02-explained');
    await page.getByRole('button', { name: 'J’ai compris, continuer' }).click();
    assert.equal(await evidence(page), 'guided_completion:guided:', 'an exhausted decision is recorded as guided, never as a success');
    assert((await boardSnapshot(page)).written > before.written);
    assert.equal(await mode(page), 'intensive', 'support increases after an exhausted decision');
    assert.equal((await readCheckpoint(page)).target, 'decision-next-step', 'complete guidance starts from the next column');
    await completeGuidedJourney(page);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '33 × 4 = 132');
    await page.context().close();
    console.log('PASS exhausted choices: explanation, guided evidence, increased support');
  }

  // 5 — Adaptive assistance.
  {
    // Guided: a difficulty with one kind of decision brings that decision back on the following columns.
    let page = await openStudent('999 × 9', 'guided', { width: 390, height: 844 });
    await answerCheckpoint(page, await readCheckpoint(page));
    await page.getByTestId('unified-primary-continue').click();
    await chooseOption(page, 'J’écris 81 dans la colonne des unités.');
    assert.doesNotMatch(await page.getByTestId('unified-feedback').innerText(), /^Exact/);
    let visited = await completeGuidedJourney(page);
    assert.equal(visited.filter(target => target === 'decision-write-result').length, 3, `the difficult decision is asked again on each later column: ${visited.join(', ')}`);
    assert.equal(await mode(page), 'guided');
    await page.context().close();
    // Guided, no difficulty: each essential decision once.
    page = await openStudent('999 × 9', 'guided', { width: 390, height: 844 });
    visited = await completeGuidedJourney(page);
    assert.equal(visited.filter(target => target === 'decision-write-result').length, 1);
    await page.context().close();
    // Correct calculations alone never reduce support: 23 × 3 has no decision to show procedural competence.
    page = await openStudent('23 × 3', 'guided', { width: 390, height: 844 });
    visited = await completeGuidedJourney(page);
    assert.deepEqual(visited, ['intermediate', 'intermediate']);
    assert.equal(await mode(page), 'guided', 'numerical success alone does not establish procedural mastery');
    await page.context().close();
    // Independent: one calculation, then the explanation continues without interruption and without a dead end.
    page = await openStudent('126 × 5', 'independent', { width: 390, height: 844 });
    visited = await completeGuidedJourney(page);
    assert.deepEqual(visited, ['intermediate']);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '126 × 5 = 630');
    await page.context().close();
    // Independent: a mistake brings targeted support back.
    page = await openStudent('126 × 5', 'independent', { width: 390, height: 844 });
    await page.getByLabel('Ta réponse').fill('29'); await page.getByTestId('unified-primary-submit').click();
    await page.getByLabel('Ta réponse').fill('31'); await page.getByTestId('unified-primary-submit').click();
    await page.getByLabel('Ta réponse').fill('30'); await page.getByTestId('unified-primary-submit').click();
    await page.getByTestId('unified-primary-continue').waitFor();
    assert.equal(await evidence(page), 'assisted_success:assisted:numerical_calculation');
    await page.getByTestId('unified-primary-continue').click();
    visited = await completeGuidedJourney(page);
    assert(visited.some(target => target.startsWith('decision')), `support returns after mistakes: ${visited.join(', ')}`);
    await page.context().close();
    console.log('PASS adaptive assistance: guided follows the difficulty, independent stays light, calculations alone do not reduce support');
  }

  // 6 — Responsive acceptance: every decision of 24 × 13 at each size, light and dark.
  for (const [width, height, dark] of [[320, 568, false], [375, 667, false], [390, 844, false], [402, 720, false], [447, 900, false], [1280, 800, false], [1440, 900, false], [390, 844, true], [1280, 800, true]]) {
    const page = await openStudent('24 × 13', 'intensive', { width, height, dark });
    const label = `${width}×${height}${dark ? ' dark' : ''}`;
    await struggleOnFirstDecision(page, 'Peu importe.', /L’ordre compte/);
    await shot(page, `responsive-${width}x${height}${dark ? '-dark' : ''}-00-wrong-decision`);
    await assertDecisionVisible(page, `${label} after a wrong decision`);
    if (dark) { assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true); await assertReadable(page, label); }
    let decisions = 0;
    await completeGuidedJourney(page, {
      before: async (checkpoint, index) => {
        if (checkpoint.kind !== 'decision') return;
        decisions += 1;
        await assertDecisionVisible(page, `${label} ${checkpoint.target} #${index}`);
        if (dark) await assertReadable(page, `${label} ${checkpoint.target}`);
        if (['decision-start-column', 'decision-row-shift', 'decision-write-result', 'decision-completion'].includes(checkpoint.target)) await shot(page, `responsive-${width}x${height}${dark ? '-dark' : ''}-${String(index).padStart(2, '0')}-${checkpoint.target}`);
      },
    });
    assert.equal(decisions, 13, `${label}: every decision of 24 × 13 was reached`);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '24 × 13 = 312');
    await shot(page, `responsive-${width}x${height}${dark ? '-dark' : ''}-complete`);
    await page.context().close();
    console.log(`PASS ${label}: choices, board and action visible together at ${decisions} decisions, no scrolling`);
  }

  // 7 — Keyboard only.
  {
    const page = await openStudent('33 × 4', 'intensive', { width: 1280, height: 800 });
    const focusNext = async predicate => { for (let guard = 0; guard < 40; guard += 1) { await page.keyboard.press('Tab'); if (await page.evaluate(predicate)) return; } throw new Error('keyboard focus never reached the expected control'); };
    // The column can be proposed from the keyboard, and the listed choices remain an equivalent alternative.
    await focusNext(() => document.activeElement?.getAttribute('data-testid') === 'board-column-target' && document.activeElement.getAttribute('data-option-id') === 'units');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-column-proposed="true"]').getAttribute('data-place-value'), 'unités');
    await focusNext(() => document.activeElement?.getAttribute('data-testid') === 'unified-primary-submit');
    await page.keyboard.press('Enter');
    assert.match(await page.getByTestId('unified-feedback').innerText(), /^Exact/);
    await focusNext(() => document.activeElement?.getAttribute('data-testid') === 'unified-primary-continue');
    await page.keyboard.press('Enter');
    await page.getByLabel('Ta réponse').waitFor();
    await focusNext(() => document.activeElement?.getAttribute('data-testid') === 'unified-answer-input');
    await page.keyboard.type('12'); await page.keyboard.press('Enter');
    await page.getByTestId('unified-primary-continue').waitFor();
    await focusNext(() => document.activeElement?.getAttribute('data-testid') === 'unified-primary-continue');
    await page.keyboard.press('Enter');
    assert.equal((await readCheckpoint(page)).target, 'decision-write-result');
    await focusNext(() => document.activeElement?.getAttribute('type') === 'radio');
    const labels = await optionLabels(page);
    const position = labels.indexOf('J’écris 2 et je retiens 1 dizaine.');
    await page.keyboard.press('Space');
    for (let step = 0; step < position; step += 1) await page.keyboard.press('ArrowDown');
    assert.equal(await page.getByTestId('unified-decision-option').nth(position).locator('input').isChecked(), true);
    const ring = await page.getByTestId('unified-decision-option').nth(position).evaluate(element => getComputedStyle(element).boxShadow);
    assert.notEqual(ring, 'none', 'the focused choice shows a visible focus ring');
    await page.keyboard.press('Enter');
    assert.equal(await page.getByTestId('unified-feedback').innerText(), 'Exact ! 12 unités, c’est 1 dizaine et 2 unités.');
    await shot(page, 'keyboard-1280-decision-validated');
    await page.context().close();
    console.log('PASS keyboard only: column proposed on the board, calculation typed, choice made with arrows and Enter');
  }

  // 8 — Reduced motion: the turn cue does not animate; with motion allowed it runs once.
  {
    const animation = async page => page.getByTestId('unified-checkpoint').evaluate(element => { const style = getComputedStyle(element); return { name: style.animationName, count: style.animationIterationCount }; });
    let page = await openStudent('33 × 4', 'intensive', { reducedMotion: 'reduce' });
    assert.equal((await animation(page)).name, 'none', 'reduced motion removes the turn animation');
    await page.context().close();
    page = await openStudent('33 × 4', 'intensive', { reducedMotion: 'no-preference' });
    const moving = await animation(page);
    assert.notEqual(moving.name, 'none'); assert.equal(moving.count, '1', 'the turn cue never loops');
    await page.context().close();
    console.log('PASS reduced motion respected');
  }

  // 9 — Actual Tutor entry points (synthetic homework 23 × 4): simple and grouped flows, recorded.
  for (const [flow, width, height, record] of [['simple', 402, 720, true], ['grouped', 402, 720, true], ['simple', 320, 568, false], ['grouped', 320, 568, false]]) {
    const page = await openTutor(flow, { width, height, record });
    const visited = await completeGuidedJourney(page, {
      before: async (checkpoint, index) => { if (checkpoint.kind === 'decision') { await assertDecisionVisible(page, `Tutor ${flow} ${width}×${height} ${checkpoint.target}`); await shot(page, `tutor-${flow}-${width}x${height}-${String(index).padStart(2, '0')}-${checkpoint.target}`); } },
      after: async (answered, index) => { if (answered.kind === 'decision') await shot(page, `tutor-${flow}-${width}x${height}-${String(index).padStart(2, '0')}-${answered.target}-validated`); },
    });
    assert.deepEqual(visited, ['intermediate', 'decision-write-result', 'multiplication-fact', 'decision-missing-operation', 'carry-sum'], `Tutor ${flow}: guided journey`);
    await page.getByTestId('unified-complete').waitFor();
    await shot(page, `tutor-${flow}-${width}x${height}-complete`);
    if (flow === 'simple') {
      await page.getByTestId('retry-original-homework').click();
      await session(page).waitFor({ state: 'detached' });
      assert.doesNotMatch(await page.locator('body').innerText(), /(?<!\d)92(?!\d)/, 'the homework answer is never shown');
    }
    const video = page.video();
    await page.context().close();
    if (record && video) await fs.rename(await video.path(), path.join(videos, `tutor-${flow}-${width}x${height}.webm`));
    console.log(`PASS Tutor ${flow} flow at ${width}×${height}${record ? ' (recorded)' : ''}`);
  }

  assert.deepEqual(errors, [], 'no page error during the journeys');
  console.log('PASS decision-based multiplication acceptance');
} finally {
  await browser.close();
}
