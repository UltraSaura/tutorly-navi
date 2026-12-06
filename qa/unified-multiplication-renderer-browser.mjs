import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { pendingCheckpoint, resolveEvent, resolveOrientation } from './decision-journey/helper.mjs';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const screenshotDir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/multiplication-renderer';
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
await fs.mkdir(screenshotDir, { recursive: true });

const corpus = [
  [23, 4], [47, 3], [126, 5], [23, 3], [105, 4], [99, 9], [999, 9],
  [24, 13], [206, 14], [0, 9], [242, 46],
];
const requiredWidths = [320, 375, 390, 447, 1280];

function stepsFor(left, right) {
  const multiplicand = String(left).split('').reverse().map(Number);
  const multiplier = String(right).split('').reverse().map(Number);
  const steps = [];
  multiplier.forEach((multiplierDigit, row) => {
    let carry = 0;
    multiplicand.forEach((multiplicandDigit, column) => {
      const intermediate = multiplicandDigit * multiplierDigit + carry;
      const outgoingCarry = Math.floor(intermediate / 10);
      steps.push({ row, column, multiplicandDigit, multiplierDigit, incomingCarry: carry, intermediate, writtenDigit: intermediate % 10, outgoingCarry, carryPosition: column + 1 });
      carry = outgoingCarry;
    });
  });
  return steps;
}

function sumStepsFor(left, right) {
  const multiplierDigits = String(right).split('').reverse().map(Number);
  const partials = multiplierDigits.map((digit, row) => {
    const value = left * digit * (10 ** row);
    return String(value).split('').reverse().map(Number);
  });
  const maxColumn = Math.max(0, ...partials.map(digits => digits.length - 1));
  const steps = [];
  let carry = 0;
  for (let column = 0; column <= maxColumn || carry > 0; column += 1) {
    const addends = partials.map(digits => digits[column] ?? 0);
    const total = addends.reduce((sum, digit) => sum + digit, carry);
    const outgoingCarry = Math.floor(total / 10);
    steps.push({ column, addends, incomingCarry: carry, total, writtenDigit: total % 10, outgoingCarry });
    carry = outgoingCarry;
  }
  return steps;
}

// The mobile-first learning sheet keeps secondary controls in the options
// menu; these helpers accept both the compact menu and any direct control.
async function openOptions(page) {
  if (await page.getByTestId('unified-options-menu').count()) return;
  await page.getByRole('button', { name: 'Options de l’explication' }).click();
}

async function closeOptions(page) {
  if (await page.getByTestId('unified-options-menu').count()) await page.getByRole('button', { name: 'Options de l’explication' }).click();
}

async function replay(page) {
  const direct = page.getByRole('button', { name: 'Rejouer', exact: true });
  if (await direct.isVisible().catch(() => false)) return direct.click();
  await openOptions(page);
  await page.getByRole('menuitem', { name: 'Recommencer' }).click();
}

async function advance(page) {
  const continueButton = page.getByTestId('unified-primary-continue');
  if (await continueButton.isVisible().catch(() => false)) return continueButton.click();
  const direct = page.getByRole('button', { name: 'Suivant', exact: true });
  if (await direct.isVisible().catch(() => false)) return direct.click();
  await openOptions(page);
  const next = page.getByRole('menuitem', { name: 'Étape suivante' });
  if (await next.isEnabled()) return next.click();
  await closeOptions(page);
}

async function settleOnIntro(page) {
  await replay(page);
  await page.getByTestId('unified-math-board').waitFor();
}

async function setAssistanceMode(page, target) {
  const mode = page.getByTestId('multiplication-assistance-mode');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const text = await mode.textContent();
    if (text.includes(target)) break;
    await openOptions(page);
    await page.getByRole('menuitem', { name: text.includes('Autonome') ? 'Plus d’aide' : 'Moins d’aide' }).click();
  }
  assert((await mode.textContent()).includes(target), `failed to select ${target} assistance`);
  await openOptions(page);
  const resume = page.getByRole('menuitem', { name: 'Reprendre' });
  if (await resume.count()) await resume.click();
  else await closeOptions(page);
}

async function verifyStep(page, left, right, step, stepIndex, capture = false) {
  const board = page.getByTestId('unified-math-board');
  assert.equal(await board.getAttribute('data-operation'), 'multiplication');
  assert.equal(await board.getAttribute('data-event-step-index'), String(stepIndex));
  // The learner first says which column or line comes next; the board highlights it only then.
  // (The shared helper checks that nothing is highlighted or announced before each decision.)
  await resolveOrientation(page);
  assert.equal(await board.getAttribute('data-active-row'), String(step.row));
  assert.equal(await board.getAttribute('data-active-column'), String(step.column));

  const multiplicandActive = page.locator('[data-testid="multiplicand-row"] [data-active-digit="true"]');
  const multiplierActive = page.locator('[data-testid="multiplier-row"] [data-active-digit="true"]');
  assert.equal(await multiplicandActive.count(), 1, 'one multiplicand digit is highlighted');
  assert.equal(await multiplierActive.count(), 1, 'one multiplier digit is highlighted');
  assert.equal(await multiplicandActive.getAttribute('data-position'), String(step.column));
  assert.equal(await multiplicandActive.getAttribute('data-digit-value'), String(step.multiplicandDigit));
  assert.equal(await multiplicandActive.innerText(), String(step.multiplicandDigit));
  assert.equal(await multiplierActive.getAttribute('data-position'), String(step.row));
  assert.equal(await multiplierActive.getAttribute('data-digit-value'), String(step.multiplierDigit));
  assert.equal(await multiplierActive.innerText(), String(step.multiplierDigit));

  const readCarryCells = () => page.locator('[data-testid="multiplication-carry-row"] [data-carry-value]').evaluateAll(cells => cells.map(cell => ({
    position: Number(cell.getAttribute('data-position')),
    value: Number(cell.getAttribute('data-carry-value')),
    kind: cell.getAttribute('data-carry-kind'),
    rect: cell.getBoundingClientRect().toJSON(),
  })));
  // A carry received from the previous column stays noted above this column in every state:
  // waiting (before the learner decides to add it) or incoming (once it joins the calculation).
  if (step.incomingCarry > 0) {
    const noted = (await readCarryCells()).find(cell => cell.position === step.column);
    assert.equal(noted?.value, step.incomingCarry, 'the carry received from the previous column is noted over its operand column');
  }

  const calculation = page.getByTestId('active-multiplication-calculation');
  const checkpoint = page.getByTestId('unified-checkpoint');
  const isCheckpoint = await checkpoint.count() > 0;
  if (isCheckpoint) {
    assert.equal(await calculation.getAttribute('data-intermediate'), null, 'checkpoint intermediate stays hidden until response');
    const unansweredResultDigit = page.locator(`[data-testid="partial-product-${step.row}"] [data-position="${step.column + step.row}"]`);
    if (await unansweredResultDigit.count()) {
      assert.equal((await unansweredResultDigit.innerText()).trim(), '', 'checkpoint result digit stays hidden until response');
    }
    const narrationAndQuestion = `${await page.getByTestId('unified-teacher-text').innerText()} ${await page.getByTestId('unified-checkpoint-question').innerText()}`;
    assert.doesNotMatch(narrationAndQuestion, new RegExp(`(?:=\\s*${step.intermediate}\\b|(?:écris|inscris|note)\\s+${step.writtenDigit}\\b)`, 'i'));
    if (capture) await page.screenshot({ path: `${screenshotDir}/${left}x${right}-column-${step.column}-checkpoint-${capture}.png`, fullPage: true });
    // Every calculation and decision of the column is answered as a learner would; the last one
    // is left validated so the fully earned board can be inspected.
    const answered = await resolveEvent(page);
    assert(answered.length > 0, 'the pending checkpoint of the column was answered');
    const calculations = answered.filter(item => item.kind !== 'decision');
    assert.equal(calculations.at(-1).answer, String(step.intermediate), `${left}×${right} column ${step.column}: the learner's last calculation is the column total`);
    if (answered.some(item => item.target === 'decision-missing-operation')) {
      assert.equal(calculations.length, 2, 'product, then product plus carry');
      assert.equal(calculations[0].answer, String(step.multiplicandDigit * step.multiplierDigit));
    }
    assert.match(await page.getByTestId('unified-feedback').innerText(), /^(Correct|Exact)/);
  }
  // Fully revealed column: the incoming carry has joined the calculation.
  assert.equal(await board.getAttribute('data-incoming-carry'), String(step.incomingCarry));
  const carryCells = await readCarryCells();
  const incoming = carryCells.find(cell => cell.position === step.column && cell.kind === 'incoming');
  if (step.incomingCarry > 0) assert.equal(incoming?.value, step.incomingCarry, 'incoming carry is visible over its operand column');
  else assert.equal(incoming, undefined);
  if (step.column > 0 && step.incomingCarry > 0) {
    assert.equal(carryCells.some(cell => cell.position === step.column - 1 && cell.value > 0), false, 'a consumed carry is removed from the previous column');
  }
  if (step.outgoingCarry > 0 && step.carryPosition < String(left).length) {
    assert.equal(await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${step.carryPosition}"]`).getAttribute('data-carry-value'), String(step.outgoingCarry), 'outgoing carry is visible in the next operand column after the calculation is revealed');
  }
  assert.equal(await calculation.getAttribute('data-intermediate'), String(step.intermediate), `${left}×${right} row ${step.row} column ${step.column} should reveal its intermediate after the checkpoint response`);
  assert.equal(await calculation.getAttribute('data-written-digit'), String(step.writtenDigit));
  assert.equal(await calculation.getAttribute('data-outgoing-carry'), String(step.outgoingCarry));
  const currentProductDigit = page.locator(`[data-testid="partial-product-${step.row}"] [data-position="${step.column + step.row}"]`);
  assert.equal(await currentProductDigit.innerText(), String(step.writtenDigit), 'written product digit is in its shifted result position');

  const multiplicandRect = position => page.locator(`[data-testid="multiplicand-row"] [data-position="${position}"]`).evaluate(element => element.getBoundingClientRect().toJSON());
  const multiplierRect = await page.locator(`[data-testid="multiplier-row"] [data-position="${step.row}"]`).evaluate(element => element.getBoundingClientRect().toJSON());
  const multiplierColumnRect = await multiplicandRect(step.row);
  assert(Math.abs(multiplierColumnRect.x + multiplierColumnRect.width / 2 - (multiplierRect.x + multiplierRect.width / 2)) < 1, 'multiplier digit aligns with its place-value column');
  const operandRect = await multiplicandRect(step.column);
  const carryRect = await page.locator(`[data-testid="multiplication-carry-row"] [data-position="${step.column}"]`).evaluate(element => element.getBoundingClientRect().toJSON());
  assert(Math.abs(operandRect.x + operandRect.width / 2 - (carryRect.x + carryRect.width / 2)) < 1, 'active operand and carry align at the same place value');
  for (const carry of carryCells) {
    const operand = await multiplicandRect(carry.position);
    assert(Math.abs(operand.x + operand.width / 2 - (carry.rect.x + carry.rect.width / 2)) < 1, 'carry aligns with its multiplicand column');
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'document has no horizontal overflow');
  assert.equal(await page.locator('[data-testid="multiplication-board-scroll-region"]').evaluate(element => element.scrollWidth <= element.clientWidth), true, 'math board does not require horizontal scrolling');
  if (capture) await page.screenshot({ path: `${screenshotDir}/${left}x${right}-column-${step.column}-result-${capture}.png`, fullPage: true });
}

try {
  for (const width of requiredWidths) {
    const page = await browser.newPage({ viewport: { width, height: width < 500 ? 850 : 960 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/dev/stuwy-explain-unified`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-explain-prototype').waitFor({ timeout: 60000 });

    const cases = width === 1280 ? corpus : [[23, 4], [47, 3], [126, 5]];
    for (const [left, right] of cases) {
      const expression = `${left} × ${right}`;
      await page.getByRole('button', { name: expression, exact: true }).click();
      await setAssistanceMode(page, 'Guidée');
      await settleOnIntro(page);
      const expectedSteps = stepsFor(left, right);
      const expectedSumSteps = sumStepsFor(left, right);
      let actualSumStepCount = 0;
      for (let index = 0; index < expectedSteps.length; index += 1) {
        await advance(page);
        const capture = width === 1280 && [23, 4].join(',') === `${left},${right}`
          ? 'desktop'
          : width === 390 && left === 23 && right === 4 ? 'mobile-390' : null;
        await verifyStep(page, left, right, expectedSteps[index], index, capture);
      }

      const finalResult = left * right;
      let guard = 0;
      while (!(await page.getByTestId('multiplication-final-result').count())) {
        assert(guard++ < 30, `${expression}: final addition or completion did not advance`);
        const sum = page.getByTestId('active-multiplication-sum');
        // Adding the lines follows the same rhythm: the learner chooses the column, calculates and
        // decides how to write the total before the board shows it.
        await resolveOrientation(page);
        if (await pendingCheckpoint(page)) {
          const pendingColumn = await sum.count() ? await sum.getAttribute('data-column') : null;
          if (pendingColumn !== null) assert.equal(await page.locator(`[data-testid="final-total"] [data-position="${pendingColumn}"][data-total-digit]`).count(), 0, 'the total digit of a column stays hidden until the learner has answered');
          await resolveEvent(page);
        }
        if (await sum.count()) {
          const expected = expectedSumSteps[actualSumStepCount++];
          assert(expected, `${expression}: unexpected extra addition event`);
          assert.equal(await sum.getAttribute('data-column'), String(expected.column));
          assert.equal(await sum.getAttribute('data-incoming-carry'), String(expected.incomingCarry));
          assert.equal(await sum.getAttribute('data-total'), String(expected.total));
          assert.equal(await sum.getAttribute('data-written-digit'), String(expected.writtenDigit));
          assert.equal(await sum.getAttribute('data-outgoing-carry'), String(expected.outgoingCarry));
          const totalRow = page.getByTestId('final-total');
          assert.equal(await totalRow.locator('[data-total-digit]').count(), expected.column + 1, 'only computed total digits are visible');
          assert.equal(await totalRow.locator(`[data-position="${expected.column}"]`).innerText(), String(expected.writtenDigit));
          if (expected.incomingCarry > 0) {
            assert.equal(await page.locator(`[data-testid="addition-carry-row"] [data-position="${expected.column}"]`).getAttribute('data-carry-kind'), 'incoming-addition');
          }
          if (expected.outgoingCarry > 0) {
            assert.equal(await page.locator(`[data-testid="addition-carry-row"] [data-position="${expected.column + 1}"]`).getAttribute('data-carry-value'), String(expected.outgoingCarry));
          }
          assert.equal(await page.locator('[data-testid^="partial-product-"]').count(), String(right).length, 'completed partial products remain visible');
        }
        await advance(page);
      }
      assert.equal(actualSumStepCount, String(right).length > 1 ? expectedSumSteps.length : 0, `${expression}: each supported partial-product addition event rendered`);
      assert.equal(await page.getByTestId('multiplication-final-result').innerText(), `${expression} = ${finalResult}`);
      if (width === 1280 && [24, 13].join(',') === `${left},${right}`) {
        assert.equal(await page.locator('[data-testid^="partial-product-"]').count(), 2);
        assert(await page.getByTestId('addition-carry-row').count());
      }
      if (left === 23 && right === 4 && width === 1280) {
        await replay(page);
        await advance(page);
        assert.equal(await page.getByTestId('unified-checkpoint').count(), 1, 'replay returns to the first checkpoint');
        await advance(page).catch(() => undefined);
      }
    }
    assert.deepEqual(errors, []);
    console.log(`PASS multiplication DOM rendering and layout at ${width}px`);
    await page.close();
  }
} finally {
  await browser.close();
}
