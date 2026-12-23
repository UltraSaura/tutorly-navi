import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { answerCheckpoint, completeGuidedJourney, assertDecisionPresentation, assertDecisionValidated, assertStudentTurn, pendingCheckpoint, resolveEvent, resolveOrientation } from './decision-journey/helper.mjs';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const dir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots';
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch();
const examples = ['33 × 4', '242 × 46', '247 + 185', '758 + 496', '326 − 157', '502 − 178', '84 ÷ 7', '347 ÷ 6', '1256 ÷ 12'];
const reviewArtifacts = JSON.parse(await fs.readFile('src/features/explanations/fixtures/cm1-multiplications-review-batch.json', 'utf8'));
const unresolved = /\b(?:undefined|null|NaN)\b|\{\{[^}]+\}\}|\$\{[^}]+\}/i;

function answerFor(question) {
  const division = question.match(/Combien de groupes de (\d+) peux-tu faire avec (\d+)/i);
  if (division) return Math.floor(Number(division[2]) / Number(division[1]));
  const multiply = question.match(/Multiplie (\d+) par (\d+)(?:, puis ajoute (\d+))?/i);
  if (multiply) return Number(multiply[1]) * Number(multiply[2]) + Number(multiply[3] || 0);
  const add = question.match(/Additionne ([\d, et]+?)(?:, puis ajoute la retenue (\d+))?\./i);
  if (add) return (add[1].match(/\d+/g) || []).reduce((total, digit) => total + Number(digit), Number(add[2] || 0));
  const subtract = question.match(/Calcule (\d+) moins (\d+)/i);
  if (subtract) return Number(subtract[1]) - Number(subtract[2]);
  const arithmetic = question.match(/Combien font (\d+)\s*([×+−-])\s*(\d+)(?:\s*\+\s*(\d+))?/i);
  const afterExchange = question.match(/combien font (\d+)\s*([×+−-])\s*(\d+)/i);
  const match = arithmetic || afterExchange;
  assert(match, `question does not expose a parseable mathematical task: ${question}`);
  const left = Number(match[1]);
  const right = Number(match[3]);
  const incoming = Number(match[4] || 0);
  if (match[2] === '×') return left * right + incoming;
  if (match[2] === '+') return left + right + incoming;
  return left - right;
}

function adaptiveMultiplicationAnswer(question, column) {
  const placeNames = ['unités', 'dizaines', 'centaines'];
  let carry = 0;
  let intermediate = 0;
  for (let position = 0; position <= column; position += 1) {
    const digit = Number('33'.at(-1 - position));
    intermediate = digit * 4 + carry;
    carry = Math.floor(intermediate / 10);
  }
  const calculation = question.match(/combien font (\d+)\s*×\s*(\d+)(?:\s*\+\s*(\d+))?/i) || question.match(/Multiplie (\d+) par (\d+)(?:, puis ajoute (\d+))?/i);
  if (calculation) return String(Number(calculation[1]) * Number(calculation[2]) + Number(calculation[3] || 0));
  if (/quelle retenue|combien d['’]unités/i.test(question)) return String(carry);
  if (/quel chiffre des unités/i.test(question)) return String(intermediate % 10);
  if (/quelle colonne/i.test(question)) return placeNames[column];
  throw new Error(`Unsupported adaptive checkpoint question: ${question}`);
}

async function clickIfPresent(locator) {
  if (await locator.count()) await locator.click();
}

async function stopAutoplay(page) {
  const direct = page.getByRole('button', { name: 'Arrêter la lecture' });
  if (await direct.isVisible().catch(() => false)) {
    await direct.click();
    return;
  }
  const options = page.getByRole('button', { name: 'Options de l’explication' });
  if (await options.isVisible().catch(() => false)) {
    await options.click();
    const pause = page.getByRole('menuitem', { name: 'Arrêter la lecture' });
    if (await pause.isVisible().catch(() => false)) await pause.click();
    else await page.keyboard.press('Escape');
  }
}

async function advanceIfAvailable(page) {
  const primary = page.getByTestId('unified-primary-continue');
  if (await primary.isVisible().catch(() => false)) {
    if (!await primary.isEnabled()) return false;
    await primary.click();
    return true;
  }
  // Fraction sessions retain their own direct playback bar; arithmetic and
  // algebra sessions use the compact options menu.
  const direct = page.getByRole('button', { name: 'Suivant', exact: true });
  if (await direct.isVisible().catch(() => false)) {
    if (!await direct.isEnabled()) return false;
    await direct.click();
    return true;
  }
  const options = page.getByRole('button', { name: 'Options de l’explication' });
  await options.click();
  const next = page.getByRole('menuitem', { name: 'Étape suivante' });
  if (!await next.isVisible().catch(() => false)) {
    await page.keyboard.press('Escape');
    return false;
  }
  const enabled = await next.isEnabled();
  if (enabled) await next.click();
  else await page.keyboard.press('Escape');
  return enabled;
}

async function submit(page, value) {
  await page.getByLabel('Ta réponse').fill(String(value));
  const validate = page.getByRole('button', { name: 'Valider', exact: true });
  const pointer = await validate.evaluate(button => {
    const rect = button.getBoundingClientRect();
    const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return { reachable: Boolean(target && (button.contains(target) || target.closest('button') === button)), blocker: target?.getAttribute('data-testid') ?? target?.tagName ?? 'outside viewport' };
  });
  assert(pointer.reachable, `validation control is occluded at the viewport center: ${JSON.stringify(pointer)}`);
  await validate.click();
}

async function submitIfAnswering(page, value) {
  const input = page.getByLabel('Ta réponse');
  if (await input.isVisible().catch(() => false)) {
    await submit(page, value);
    return true;
  }
  return false;
}

try {
  for (const width of [1280, 375]) {
    const page = await browser.newPage({ viewport: { width, height: width < 500 ? 812 : 900 } });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(`${base}/dev/stuwy-explain-unified`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-explain-prototype').waitFor();
    // This corpus verifies the shared teaching engine. The development-only
    // selector is tested separately and must not consume the student viewport.
    const selectorChromeCss = '[data-testid="unified-explain-prototype"] > [aria-label="Choisir un exemple"], [data-testid="unified-explain-prototype"] > div:has(#division-preview-grade) { display:none !important }';
    let selectorChromeStyle = await page.addStyleTag({ content: selectorChromeCss });
    await page.getByTestId('unified-teacher-text').waitFor();
    await stopAutoplay(page);
    // Autoplay may already have reached the first student checkpoint before the
    // browser test observes the page. Do not try to advance past an unanswered checkpoint.
    if (await page.getByTestId('unified-checkpoint').count() === 0) {
      await advanceIfAvailable(page);
    }

    const teacher = page.getByTestId('unified-teacher-text');
    const initialQuestion = page.getByTestId('unified-checkpoint-question');
    // Guided support: the learner calculates first. The column still holds decisions, so the
    // teacher line is generated from the engine and is not labelled as approved external content;
    // the question, hints and demonstration of the calculation still come from the approved artifact.
    const firstCheckpoint = await pendingCheckpoint(page);
    assert.deepEqual([firstCheckpoint.kind, firstCheckpoint.target, firstCheckpoint.eventRef], ['calculation', 'intermediate', 'multiplication:digit:row0:column0']);
    await assertStudentTurn(page, '33 × 4 units calculation');
    assert.equal(await teacher.getAttribute('data-content-source'), 'engine-derived');
    assert.equal(await page.getByTestId('teaching-content-provenance').textContent(), 'Explication du professeur');
    assert.match(await teacher.textContent(), /unités/);
    assert.doesNotMatch(await teacher.textContent(), /retenue|dizaine/i, 'the teacher must not announce the carry before the learner has calculated');
    assert.doesNotMatch(await teacher.textContent(), unresolved);
    assert.equal(await initialQuestion.textContent(), 'Combien font 3 × 4 ?');
    assert.equal(await page.locator('[data-testid="multiplier-row"] [data-position="0"]').getAttribute('data-active-digit'), 'true');
    assert.equal(await page.locator('[data-testid="multiplier-row"] [data-position="1"]').getAttribute('data-active-digit'), null);
    assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0, 'checkpoint result must stay hidden');
    assert.equal(await page.locator('[data-testid="unified-math-board"] [data-carry-value]').count(), 0, 'no carry is shown before the learner decides how to write the product');
    assert.doesNotMatch(`${await teacher.textContent()} ${await initialQuestion.textContent()}`, /\b12\b/);
    if (width === 1280) await page.screenshot({ path: `${dir}/unified-external-33x4-checkpoint-desktop.png`, fullPage: true });
    else await page.screenshot({ path: `${dir}/unified-external-33x4-checkpoint-mobile.png`, fullPage: true });

    const expected = answerFor(await initialQuestion.textContent());
    await submit(page, expected + 1);
    assert.match(await page.getByTestId('unified-feedback').textContent(), /trop grand/i);
    assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0);
    assert.doesNotMatch(await page.getByTestId('unified-feedback').textContent(), /\b12\b/);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.match(await page.getByTestId('unified-hint').textContent(), /groupes de trois|groupes contenant/i);
    assert.doesNotMatch(await page.getByTestId('unified-hint').textContent(), /\b12\b/);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.match(await page.getByTestId('unified-hint').textContent(), /4 \+ 4 \+ 4/);
    await submit(page, expected + 1);
    await page.getByTestId('multiplication-assistance-options').waitFor();
    await page.getByRole('button', { name: 'Fermer', exact: true }).click();
    await page.getByTestId('show-guided-demonstration').click();
    assert.match(await page.getByTestId('guided-demonstration').textContent(), /dessine quatre groupes/i);
    assert.doesNotMatch(await page.getByTestId('guided-demonstration').textContent(), /\b12\b/);
    await page.getByRole('button', { name: 'J’ai compris, continuer' }).click();
    // The learner now finishes the units column: every remaining calculation and decision of the
    // column is answered as a learner would (the shared helper checks that no decision is hinted
    // at in advance and that the board reacts only to validated decisions).
    const unitsColumn = await resolveEvent(page);
    for (const answered of unitsColumn) assert.equal(answered.eventRef, 'multiplication:digit:row0:column0');
    assert(await page.locator('[data-testid="partial-product-0"]').count() === 1, 'the units digit is written once the column is resolved');
    assert.equal((await page.locator('[data-testid="partial-product-0"]').textContent()).includes('2'), true);
    assert.equal((await page.locator('[data-testid="partial-product-0"]').textContent()).includes('1'), false, 'the carried ten is not written in the result line');
    assert.equal(await page.locator('[data-testid="unified-math-board"] [data-carry-value="1"]').count(), 1, 'the carried ten is noted above the tens column');
    await advanceIfAvailable(page);

    // Tens column. Wait for the actual next event and its answer control, not
    // merely the preceding click or the active digit's visual highlight.
    await page.waitForFunction(() => {
      const checkpoint = document.querySelector('[data-testid="unified-checkpoint"]');
      return checkpoint?.getAttribute('data-event-ref') === 'multiplication:digit:row0:column1'
        && Boolean(checkpoint.querySelector('[data-testid="unified-primary-submit"]'));
    });
    // The learner first says what comes next; nothing announces the carry before
    // the learner notices that it has to be added.
    await resolveOrientation(page);
    assert.equal(await page.locator('[data-testid="multiplicand-row"] [data-position="1"]').getAttribute('data-active-digit'), 'true');
    const tensCheckpoints = [];
    let tensNarration = '';
    const tensColumn = await resolveEvent(page, {
      before: async checkpoint => {
        tensCheckpoints.push(checkpoint.target);
        const narration = await teacher.textContent();
        const question = await page.getByTestId('unified-checkpoint-question').textContent();
        tensNarration += ` ${narration}`;
        assert.doesNotMatch(narration, unresolved);
        assert.doesNotMatch(`${narration} ${question}`, /(?:=\s*13\b|(?:écris|inscris|note)\s+3\s+dizaines)/i, 'the checkpoint answer must remain concealed until the learner responds');
        if (checkpoint.target === 'multiplication-fact') {
          assert.equal(question, 'Multiplie 3 par 4.');
          assert.doesNotMatch(`${narration} ${question}`, /retenue|\+\s*1/i, 'the carry must not be announced while the learner multiplies the tens');
          if (width === 1280) await page.screenshot({ path: `${dir}/unified-external-33x4-carry-desktop.png`, fullPage: true });
          else await page.screenshot({ path: `${dir}/unified-external-33x4-carry-mobile.png`, fullPage: true });
        }
        if (checkpoint.target === 'carry-sum') {
          assert.equal(question, 'Ajoute 1 à 12.');
          assert.match(narration, /retenue/i, 'once the learner has decided to add it, the carry is named');
        }
      },
    });
    assert.deepEqual(tensCheckpoints.filter(target => ['multiplication-fact', 'decision-missing-operation', 'carry-sum'].includes(target)), ['multiplication-fact', 'decision-missing-operation', 'carry-sum'], `tens column: ${tensCheckpoints.join(', ')}`);
    assert.match(tensNarration, /dizaines/i);
    assert.equal(tensColumn.find(answered => answered.target === 'carry-sum').answer, '13');
    assert.match(await page.getByTestId('unified-feedback').textContent(), /^(Correct|Exact)/i);
    assert.equal((await page.locator('[data-testid="partial-product-0"]').textContent()).replace(/\s+/g, ''), '132');
    // The closing explanation is the approved authored text again, and is labelled as such.
    await advanceIfAvailable(page);
    await page.getByTestId('unified-complete').waitFor();
    assert.equal(await teacher.getAttribute('data-content-source'), 'external-validated');
    assert.match(await page.getByTestId('teaching-content-provenance').textContent(), /contenu externe validé/i);
    assert.match(await teacher.textContent(), /132/);
    assert.doesNotMatch(await teacher.textContent(), unresolved);

    for (const expression of examples.slice(1)) {
      await selectorChromeStyle.evaluate(element => element.remove());
      await page.getByRole('button', { name: expression, exact: true }).click();
      selectorChromeStyle = await page.addStyleTag({ content: selectorChromeCss });
      await stopAutoplay(page);
      let frameCount = 0;
      while (!(await page.getByTestId('unified-complete').count())) {
        assert(frameCount++ < 80, `${expression}: timeline did not complete`);
        const explanation = await teacher.textContent();
        assert(explanation?.trim(), `${expression}: missing event explanation at frame ${frameCount}`);
        assert.doesNotMatch(explanation, unresolved, `${expression}: unresolved student-facing explanation`);
        const checkpoint = page.getByTestId('unified-checkpoint');
        if (await checkpoint.count()) {
          const question = await initialQuestion.textContent();
          assert(question?.trim(), `${expression}: checkpoint has no mathematical task`);
          assert.doesNotMatch(question, /resultat de cette étape|résultat de cette étape/i);
          const pending = await pendingCheckpoint(page);
          if (pending?.kind === 'decision') {
            // A procedural decision: asked neutrally, then the board reacts to the validated choice only.
            await assertStudentTurn(page, `${expression} ${pending.target}`);
            const before = await assertDecisionPresentation(page, pending);
            await answerCheckpoint(page, pending);
            await page.getByTestId('unified-primary-continue').waitFor();
            await assertDecisionValidated(page, pending, before);
          } else {
            const answer = pending?.target ? Number((await answerCheckpoint(page, pending)).answer) : answerFor(question);
            const answerDisclosure = new RegExp(`(?:=\\s*${answer}\\b|(?:écris|inscris|note|réponse est)\\s+(?:(?:le|la)\\s+)?${answer}\\b)`, 'i');
            assert.doesNotMatch(explanation, answerDisclosure, `${expression}: checkpoint answer leaked in teacher narration`);
            if (!pending?.target) await submit(page, answer);
          }
          assert.match(await page.getByTestId('unified-feedback').textContent(), /^(Correct|Exact)/);
          await advanceIfAvailable(page);
        } else {
          assert(await advanceIfAvailable(page), `${expression}: next event is inaccessible`);
        }
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${expression}: unexpected horizontal overflow`);
    }

    await selectorChromeStyle.evaluate(element => element.remove());
    await page.getByRole('button', { name: '242 × 46', exact: true }).click();
    selectorChromeStyle = await page.addStyleTag({ content: selectorChromeCss });
    while ((await page.getByTestId('multiplication-assistance-mode').textContent()).includes('Pas à pas')) {
      await page.getByRole('button', { name: 'Moins d’aide' }).click();
    }
    await stopAutoplay(page);
    let secondPartialProductCheckpointFound = false;
    for (let frame = 0; frame < 60; frame += 1) {
      const secondMultiplierDigit = page.locator('[data-testid="multiplier-row"] [data-position="1"]');
      const question = page.getByTestId('unified-checkpoint-question');
      if (await secondMultiplierDigit.getAttribute('data-active-digit') === 'true') {
        // The learner may first have to say where the new line starts; the calculation follows.
        const orientation = await resolveOrientation(page);
        for (const decision of orientation) assert(['decision-next-step', 'decision-row-shift'].includes(decision.target), `unexpected decision before the second line: ${decision.target}`);
        if (await pendingCheckpoint(page)) assert.equal(await question.textContent(), 'Multiplie 2 par 4.');
        secondPartialProductCheckpointFound = true;
        break;
      }
      const pending = await pendingCheckpoint(page);
      if (pending) {
        await assertStudentTurn(page, `242 × 46 ${pending.target}`);
        const before = pending.kind === 'decision' ? await assertDecisionPresentation(page, pending) : null;
        await answerCheckpoint(page, pending);
        await page.getByTestId('unified-primary-continue').waitFor();
        if (before) await assertDecisionValidated(page, pending, before);
        assert(await advanceIfAvailable(page), 'answered checkpoint must allow continuation');
      }
      else if (await question.count()) {
        assert(await advanceIfAvailable(page), 'answered checkpoint must allow continuation');
      }
      else {
        assert(await advanceIfAvailable(page), 'partial-product timeline must remain navigable');
      }
    }
    assert(secondPartialProductCheckpointFound, 'second multiplier digit highlight was not reached');
    assert.equal(await page.locator('[data-testid="multiplier-row"] [data-position="1"]').getAttribute('data-active-digit'), 'true', 'tens multiplier digit must be highlighted for the second partial product');
    assert.equal(await page.locator('[data-testid="multiplier-row"] [data-position="0"]').getAttribute('data-active-digit'), null, 'the units multiplier digit must not remain highlighted');
    await page.getByRole('button', { name: 'Fractions · 3/4 + 1/2', exact: true }).click();
    await page.getByTestId('unified-fraction-explain').waitFor();
    await page.getByTestId('unified-checkpoint').waitFor();
    const fractionTeacher = page.getByTestId('unified-teacher-text');
    const equivalenceQuestion = page.getByTestId('unified-checkpoint-question');
    assert.equal(await equivalenceQuestion.textContent(), 'Combien de quarts représentent la moitié 1/2 ?');
    assert.doesNotMatch(`${await fractionTeacher.textContent()} ${await equivalenceQuestion.textContent()}`, /2\s*\/\s*4|deux quarts/i, 'fraction checkpoint answer must remain hidden before a response');
    assert.deepEqual(await page.getByTestId('fraction-second-bar').evaluate(element => [element.dataset.numerator, element.dataset.denominator]), ['1', '2'], 'visual board must not pre-reveal the equivalent quarter count');
    if (width === 1280) await page.screenshot({ path: `${dir}/unified-fractions-equivalence-checkpoint-desktop.png`, fullPage: true });
    else await page.screenshot({ path: `${dir}/unified-fractions-equivalence-checkpoint-mobile.png`, fullPage: true });
    const partition = page.getByTestId('fraction-partition-toggle');
    await partition.click();
    assert.equal(await partition.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await page.getByTestId('fraction-second-bar').evaluate(element => [element.dataset.numerator, element.dataset.denominator]), ['2', '4']);
    assert.equal(await page.getByTestId('unified-checkpoint-question').textContent(), 'Combien de quarts représentent la moitié 1/2 ?');
    assert.equal(await page.getByTestId('unified-feedback').count(), 0, 'manipulation alone must not validate the answer');
    assert.equal(await page.getByRole('button', { name: 'Suivant', exact: true }).isDisabled(), true);
    await partition.click();
    assert.deepEqual(await page.getByTestId('fraction-second-bar').evaluate(element => [element.dataset.numerator, element.dataset.denominator]), ['1', '2']);
    await submit(page, 1);
    assert.match(await page.getByTestId('unified-feedback').textContent(), /trop peu de quarts/i);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.match(await page.getByTestId('unified-hint').textContent(), /deux parts égales/i);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.match(await page.getByTestId('unified-hint').textContent(), /couvre deux des quatre quarts/i);
    await submit(page, 2);
    assert.match(await page.getByTestId('unified-feedback').textContent(), /^(Correct|Exact)/);
    assert.deepEqual(await page.getByTestId('fraction-second-bar').evaluate(element => [element.dataset.numerator, element.dataset.denominator]), ['2', '4'], 'correct response should reveal the equivalent quarter representation');
    await advanceIfAvailable(page);
    assert.equal(await page.getByTestId('unified-checkpoint-question').textContent(), 'Combien font 3 quarts plus 2 quarts ?');
    assert.doesNotMatch(await fractionTeacher.textContent(), /5\/4|font 5/i, 'sum must remain hidden until the addition checkpoint response');
    await submit(page, 5);
    assert.match(await page.getByTestId('unified-feedback').textContent(), /^(Correct|Exact)/);
    await advanceIfAvailable(page);
    assert.match(await fractionTeacher.textContent(), /5\/4/);
    assert.equal(await page.getByTestId('unified-complete').count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, 'fraction example: unexpected horizontal overflow');
    if (width === 1280) await page.screenshot({ path: `${dir}/unified-fractions-complete-desktop.png`, fullPage: true });
    else await page.screenshot({ path: `${dir}/unified-fractions-complete-mobile.png`, fullPage: true });
    assert.deepEqual(pageErrors, []);
    console.log(`PASS ${width}px: arithmetic acceptance, fraction checkpoints, hints, answer hiding, authored lesson, and responsive overflow`);
    await page.close();
  }

  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 900 } });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(`${base}/dev/stuwy-explain-unified`, { waitUntil: 'domcontentloaded' });

    await page.getByRole('button', { name: /12,35 \+ 2/ }).click();
    await page.getByTestId('unified-number-explain').waitFor();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.equal(await page.getByTestId('teaching-content-provenance').textContent(), 'Explication du professeur · contenu externe validé');
    assert.match(await page.getByTestId('unified-teacher-text').textContent(), /12,35/);
    assert.doesNotMatch(`${await page.getByTestId('unified-teacher-text').textContent()} ${await page.getByTestId('unified-checkpoint-question').textContent()}`, /14,35/);
    assert.equal(await page.getByTestId('number-board').getAttribute('data-board'), 'place-value');
    if (width === 1280) await page.screenshot({path:`${dir}/unified-decimal-checkpoint-desktop.png`,fullPage:true});
    else await page.screenshot({path:`${dir}/unified-decimal-checkpoint-mobile.png`,fullPage:true});
    await submit(page, 14);
    assert.match(await page.getByTestId('unified-feedback').textContent(), /Vérifie que tu ajoutes deux unités/i);
    await page.getByRole('button', {name:/Indice/}).click();
    assert.match(await page.getByTestId('unified-hint').textContent(),/chiffre des unités/i);
    await submit(page, '14,35');
    assert.match(await page.getByTestId('unified-feedback').textContent(), /^(Correct|Exact)/);
    await advanceIfAvailable(page);
    assert.match(await page.getByTestId('unified-teacher-text').textContent(),/opération inverse/i);
    await advanceIfAvailable(page);
    assert.equal(await page.getByTestId('unified-complete').count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if(width===1280)await page.screenshot({path:`${dir}/unified-decimal-complete-desktop.png`,fullPage:true});
    else await page.screenshot({path:`${dir}/unified-decimal-complete-mobile.png`,fullPage:true});

    await page.getByRole('button',{name:/25 % de 80/}).click();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.equal(await page.getByTestId('number-board').getAttribute('data-board'),'percent-bar');
    assert.doesNotMatch(`${await page.getByTestId('unified-teacher-text').textContent()} ${await page.getByTestId('unified-checkpoint-question').textContent()}`,/=\s*20\b/);
    await submit(page,20);
    assert.match(await page.getByTestId('unified-feedback').textContent(),/^(Correct|Exact)/);
    await advanceIfAvailable(page);
    assert.match(await page.getByTestId('unified-teacher-text').textContent(),/Quatre parts de 25 %/);
    await advanceIfAvailable(page);
    assert.match(await page.getByTestId('unified-teacher-text').textContent(),/25 % de 80 = 20/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if(width===1280)await page.screenshot({path:`${dir}/unified-percent-complete-desktop.png`,fullPage:true});
    else await page.screenshot({path:`${dir}/unified-percent-complete-mobile.png`,fullPage:true});

    await page.getByRole('button',{name:/20 sur 80 en pourcentage/}).click();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.equal(await page.getByTestId('number-board').getAttribute('data-board'),'percent-bar');
    assert.doesNotMatch(await page.getByTestId('number-board').textContent(),/25 %/,'part-to-percentage answer must stay hidden before the response');
    await submit(page,'25 %');
    assert.match(await page.getByTestId('unified-feedback').textContent(),/^(Correct|Exact)/);
    await advanceIfAvailable(page);
    await advanceIfAvailable(page);
    assert.equal(await page.getByTestId('unified-complete').count(),1);

    await page.getByRole('button',{name:/3 → 12/}).click();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.equal(await page.getByTestId('number-board').getAttribute('data-board'),'ratio-table');
    await submit(page,20);
    assert.match(await page.getByTestId('unified-feedback').textContent(),/^(Correct|Exact)/);
    await advanceIfAvailable(page);
    assert.match(await page.getByTestId('unified-teacher-text').textContent(),/Vérifions la proportion/);
    await advanceIfAvailable(page);
    assert.match(await page.getByTestId('unified-teacher-text').textContent(),/12 € ÷ 3 = 4 € par objet/);
    await page.getByRole('button',{name:/12 ÷ 3 pour une unité/}).click();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.equal(await page.getByTestId('number-board').getAttribute('data-board'),'ratio-table');
    await submit(page,4);
    assert.match(await page.getByTestId('unified-feedback').textContent(),/^(Correct|Exact)/);
    await advanceIfAvailable(page);
    assert.match(await page.getByTestId('unified-teacher-text').textContent(),/Vérifions le taux unitaire/);
    await advanceIfAvailable(page);
    assert.equal(await page.getByTestId('unified-complete').count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(pageErrors,[]);
    await page.getByRole('button',{name:/80 après augmentation de 10 %/}).click();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.match(await page.getByTestId('unified-checkpoint-question').textContent(),/Combien vaut 10 % de 80/);
    assert.doesNotMatch(await page.getByTestId('number-board').textContent(),/88/,'final increased quantity must remain hidden while the student calculates the percentage amount');
    await submit(page,8);
    assert.match(await page.getByTestId('unified-feedback').textContent(),/^(Correct|Exact)/);
    assert.doesNotMatch(await page.getByTestId('number-board').textContent(),/88/,'answering the variation must not reveal the final increased quantity early');
    await advanceIfAvailable(page);
    assert.match(await page.getByTestId('unified-teacher-text').textContent(),/variation vaut 8.*88/);
    await advanceIfAvailable(page);
    assert.equal(await page.getByTestId('unified-complete').count(),1);
    for (const [expression,answer] of [
      ['3/4 − 1/4','1/2'],['3/4 ? 2/3','>'],['2/3 × 3/4','1/2'],['3/4 ÷ 1/2','3/2'],
      ['6/8 en fraction simplifiée','3/4'],['3/4 = ?/8','6'],['7/4 en nombre mixte','1 3/4'],
      ['1 3/4 en fraction impropre','7/4'],['Placer 3/4 sur la droite','0 à 1']
    ]) {
      console.log(`TEST fraction operation: ${expression}`);
      await page.getByRole('button',{name:new RegExp(expression.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}).click();
      await page.getByTestId('unified-checkpoint').waitFor();
      if(expression==='3/4 − 1/4')await page.screenshot({path:`${dir}/phase6d-fraction-subtraction-checkpoint-${width}.png`,fullPage:true});
      assert.equal(await page.getByTestId('fraction-final-result').count(),0,`${expression}: result must remain hidden before the response`);
      if(expression==='Placer 3/4 sur la droite')assert.equal(await page.getByTestId('fraction-number-line').count(),1);
      if (['3/4 ? 2/3','6/8 en fraction simplifiée','3/4 = ?/8'].includes(expression)) {
        const toggle = page.getByTestId('advanced-fraction-partition-toggle');
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.getByTestId('fraction-final-result').count(), 0);
        assert.equal(await page.getByTestId('unified-feedback').count(), 0);
        assert.equal(await page.getByRole('button', { name: 'Suivant', exact: true }).isDisabled(), true);
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      }
      await submit(page,'999');
      assert.doesNotMatch(await page.getByTestId('unified-feedback').textContent(),/^(Correct|Exact)/);
      await page.getByRole('button',{name:/Indice/}).click();
      assert.equal(await page.getByTestId('unified-hint').count(),1);
      await submit(page,answer);
      assert.match(await page.getByTestId('unified-feedback').textContent(),/^(Correct|Exact)/);
      await advanceIfAvailable(page);
      await advanceIfAvailable(page);
      assert.equal(await page.getByTestId('unified-complete').count(),1,`${expression}: completes through the common session`);
      const finalResult=expression==='3/4 = ?/8'?'6/8':expression==='Placer 3/4 sur la droite'?'3/4':answer;
      assert.equal(await page.getByTestId('fraction-final-result').textContent(),finalResult);
      if(expression==='3/4 − 1/4')await page.screenshot({path:`${dir}/phase6d-fraction-subtraction-complete-${width}.png`,fullPage:true});
    }
    await page.getByRole('button',{name:/algebra:tiles/}).click();
    await page.getByTestId('algebra-tiles-activity').waitFor();
    await page.getByRole('button',{name:'Ajouter une tuile x'}).click();
    await page.getByRole('button',{name:'Ajouter une tuile x'}).click();
    await page.getByRole('button',{name:'Ajouter une tuile x'}).click();
    await page.getByRole('button',{name:'Ajouter une unité'}).click();
    await page.getByRole('button',{name:'Ajouter une unité'}).click();
    await page.getByRole('button',{name:'Valider',exact:true}).click();
    assert.match(await page.getByTestId('algebra-tiles-activity').textContent(),/coefficient/i);
    await page.screenshot({path:`${dir}/phase7-algebra-tiles-${width}.png`,fullPage:true});
    const algebraCases = [
      ['algebra:substitute:2x+3:x=4','11'],
      ['algebra:combine:2x+3x-4+7','5x + 3'],
      ['algebra:distribute:3(x+2)','3x + 6'],
      ['algebra:expand:(x+2)(x+3)','x² + 5x + 6'],
      ['algebra:factor:x²-5x+6','(x − 2)(x − 3)'],
    ];
    for (const [selector, expected] of algebraCases) {
      await page.getByRole('button',{name:new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}).click();
      const activity=page.getByTestId('algebra-transformation-activity');
      await activity.waitFor();
      assert.match(await page.getByTestId('algebra-explanation').textContent(),/terme|x|parenthèse/i);
      await page.getByLabel('Transformation algébrique').fill('999');
      await page.getByRole('button',{name:'Vérifier'}).click();
      assert.equal(await page.getByTestId('algebra-tile-visual').count(),1);
      await activity.getByRole('button',{name:/Indice/}).click();
      await page.getByLabel('Transformation algébrique').fill('998');
      await page.getByRole('button',{name:'Vérifier'}).click();
      await page.getByRole('button',{name:'Voir la démonstration'}).click();
      assert.equal(await page.getByTestId('algebra-guided-demonstration').count(),1);
      await page.getByLabel('Transformation algébrique').fill(expected);
      await page.getByRole('button',{name:'Vérifier'}).click();
      assert.equal(await page.getByTestId('algebra-transformation-complete').count(),1,`${selector} should validate the exact transformation`);
    }
    await page.getByRole('button',{name:/algebra:expand:\(x\+2\)\(x\+3\)/}).click();
    await page.getByTestId('phase7-authored-intro').waitFor();
    assert.match(await page.getByTestId('phase7-authored-intro').textContent(),/La multiplication se distribue/);
    await page.getByTestId('algebra-transformation-activity').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    const relationCases = [
      ['equation:variables:2(x+3)=x+10','4'],
      ['equation:fractional:x/2+1=3/4','-1/2'],
      ['inequality:negative:2x+3>5x-6','x < 3'],
      ['equation:identity:2x+1=2x+1','infinité de solutions'],
      ['equation:contradiction:2x+1=2x+2','aucune solution'],
      ['system:unique:2x+y=5;x-y=1','x=2; y=1'],
      ['system:infinite:2x+2y=4;x+y=2','infinité de solutions'],
      ['system:none:2x+2y=4;x+y=3','aucune solution'],
    ];
    for (const [selector, expected] of relationCases) {
      await page.getByRole('button',{name:new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}).click();
      await page.getByTestId('linear-relation-activity').waitFor();
      await page.getByLabel('Solution de la relation').fill('incorrect');
      await page.getByRole('button',{name:'Vérifier'}).click();
      assert.match(await page.getByTestId('linear-relation-activity').textContent(),/termes en x|termes semblables|coefficients|division par|deux équations/i);
      await page.getByTestId('linear-relation-activity').getByRole('button',{name:/Indice/}).click();
      await page.getByLabel('Solution de la relation').fill(expected);
      await page.getByRole('button',{name:'Vérifier'}).click();
      assert.equal(await page.getByTestId('linear-relation-complete').count(),1,`${selector} should validate the exact relation`);
      if(selector.startsWith('inequality:')) assert.match(await page.getByTestId('linear-relation-complete').textContent(),/reverse the inequality direction/i);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.getByRole('button',{name:/equation:3x\+5=20/}).click();
    await page.getByTestId('equation-decomposition-activity').waitFor();
    await page.getByRole('button',{name:'Animer l’opération'}).click();
    await page.getByTestId('equation-operation').waitFor();
    await page.getByRole('button',{name:'Voir le résultat'}).click();
    await page.getByTestId('equation-after').waitFor();
    await page.screenshot({path:`${dir}/phase7-equation-${width}.png`,fullPage:true});
    await page.getByRole('button',{name:/function:y=2x\+1/}).click();
    await page.getByTestId('linear-function-activity').waitFor();
    await page.getByRole('button',{name:'Explorer'}).click();
    assert.equal(await page.getByTestId('live-equation').count(),1);
    assert.equal(await page.getByTestId('function-value-table').count(),1);
    await page.getByRole('button',{name:'M’entraîner'}).click();
    await page.getByRole('button',{name:'Augmenter Coefficient directeur a'}).click();
    await page.getByRole('button',{name:'Augmenter Coefficient directeur a'}).click();
    await page.getByRole('button',{name:'Augmenter Ordonnée à l’origine b'}).click();
    assert.match(await page.getByTestId('live-equation').textContent(),/f\(x\) = 2x \+ 1/);
    assert.equal(await page.getByTestId('line-intersection').count(),1,'affine lines should show their visible computed intersection');
    assert.match(await page.getByTestId('function-intersection').textContent(),/Intersection visible en \(1 ; 3\)/);
    assert.equal(await page.locator('[data-testid="function-value-table"] tr').nth(1).locator('td').nth(3).textContent(),'3');
    await page.screenshot({path:`${dir}/phase7-affine-intersection-${width}.png`,fullPage:true});
    await page.getByRole('button',{name:/quadratic:y=/}).click();
    await page.getByTestId('quadratic-function-activity').waitFor();
    const initialCurve = await page.getByTestId('quadratic-curve').getAttribute('d');
    await page.getByRole('button',{name:'Augmenter h'}).click();
    await page.getByRole('button',{name:'Diminuer k'}).click();
    await page.getByRole('button',{name:'Diminuer k'}).click();
    await page.getByRole('button',{name:'Diminuer k'}).click();
    await page.getByRole('button',{name:'Diminuer k'}).click();
    assert.notEqual(await page.getByTestId('quadratic-curve').getAttribute('d'),initialCurve,'graph geometry must follow live parameter changes');
    assert.equal(await page.getByTestId('quadratic-vertex').getAttribute('cx'),'205');
    assert.equal(await page.locator('[data-testid^="quadratic-root-"]').count(),2);
    await page.getByRole('button',{name:'Indice 0/3'}).click();
    await page.getByRole('button',{name:'Vérifier la parabole'}).click();
    assert.equal(await page.getByTestId('quadratic-function-complete').count(),1);
    assert.match(await page.getByTestId('quadratic-function-complete').textContent(),/Sommet : \(1 ; -4\).*Racines réelles : -1 ; 3/);
    await page.screenshot({path:`${dir}/phase7-quadratic-complete-${width}.png`,fullPage:true});
    await page.getByRole('button',{name:/graph:fit/}).click();
    await page.getByTestId('line-fit-activity').waitFor();
    assert.equal(await page.locator('[data-testid="line-fit-activity"] svg').count(),1);
    await page.screenshot({path:`${dir}/phase7-line-fit-${width}.png`,fullPage:true});
    await page.getByRole('button',{name:/coordinate:\(3,2\)/}).click();
    await page.getByTestId('coordinate-plane-activity').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    console.log(`PASS ${width}px: reused algebra tiles, equation transformations, affine graph, line fit, and coordinates`);
    assert.deepEqual(pageErrors,[]);
    console.log(`PASS ${width}px: arithmetic, fractions, decimals, percentages, proportions; checkpoints, remediation, hint paths, result privacy and responsive overflow`);
    await page.close();
  }

  for (const artifact of reviewArtifacts) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const apiMethods = [];
    await page.route('**/rest/v1/**', async route => {
      apiMethods.push(route.request().method());
      if (route.request().method() !== 'GET') return route.abort();
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/functions/v1/**', route => route.abort());
    const authoredFirstEvent = artifact.events.find(event => event.eventRef === 'multiplication:digit:row0:column0');
    // Independent support: the column has no decision, so the approved authored explanation is shown and labelled.
    await page.goto(`${base}/dev/stuwy-explain-unified?review=${artifact.artifactId}&mode=independent`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('cm1-artifact-review').waitFor();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.match(await page.getByTestId('teaching-content-provenance').textContent(), /contenu externe validé/i);
    assert.equal(await page.getByTestId('unified-teacher-text').getAttribute('data-content-source'), 'external-validated');
    assert.equal(await page.getByTestId('unified-teacher-text').textContent(), authoredFirstEvent.explanation);
    assert.equal(await page.getByTestId('unified-checkpoint-question').textContent(), authoredFirstEvent.question);
    assert.match(await page.getByTestId('multiplication-checkpoint-progress').textContent(), /Vérification 1 \/ 1/);
    assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0, 'checkpoint result stays hidden before a response');

    // Complete guidance: the learner decides first. Authored text written for one calculation per
    // column is not shown while the column still holds decisions; the calculation keeps its approved
    // question, hints and remediation.
    await page.goto(`${base}/dev/stuwy-explain-unified?review=${artifact.artifactId}&mode=intensive`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('cm1-artifact-review').waitFor();
    await page.getByTestId('unified-checkpoint').waitFor();
    assert.equal((await pendingCheckpoint(page)).target, 'decision-start-column');
    assert.equal(await page.getByTestId('unified-teacher-text').getAttribute('data-content-source'), 'engine-derived');
    assert.equal(await page.getByTestId('teaching-content-provenance').textContent(), 'Explication du professeur');
    assert.notEqual(await page.getByTestId('unified-teacher-text').textContent(), authoredFirstEvent.explanation);
    assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0, 'nothing is written before the first decision');
    const orientation = await resolveOrientation(page);
    assert.deepEqual(orientation.map(decision => decision.target), ['decision-start-column']);
    assert.equal((await pendingCheckpoint(page)).target, 'intermediate');
    assert.notEqual(await page.getByTestId('unified-teacher-text').textContent(), authoredFirstEvent.explanation, 'authored text waits while the column has a pending decision');
    assert.equal(await page.getByTestId('unified-checkpoint-question').textContent(), authoredFirstEvent.question);
    assert.match(await page.getByTestId('review-artifact-metadata').textContent(), new RegExp(artifact.metadata.learningObjective));
    assert.match(await page.getByTestId('cm1-artifact-review').textContent(), /contenu technique, non approuvé/i);
    assert.equal(await page.getByTestId('unified-hint').count(), 0, 'authored hints stay hidden until requested');
    assert.equal(await page.locator('[data-testid="partial-product-0"]').count(), 0, 'checkpoint result stays hidden before a response');
    const intensiveProgress = (await page.getByTestId('multiplication-checkpoint-progress').textContent()).match(/Vérification (\d+) \/ (\d+)/);
    assert(intensiveProgress && Number(intensiveProgress[2]) > 1, 'complete guidance asks more than the single calculation of the column');
    const firstAnswer = artifact.canonicalExample.left % 10 * artifact.canonicalExample.right;
    await submit(page, firstAnswer + 1);
    assert.equal(await page.getByTestId('unified-feedback').textContent(), authoredFirstEvent.remediation.tooHigh);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.equal(await page.getByTestId('unified-hint').textContent(), authoredFirstEvent.hints[0]);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.equal(await page.getByTestId('unified-hint').textContent(), authoredFirstEvent.hints[1]);
    await submit(page, firstAnswer - 1);
    await page.getByTestId('show-guided-demonstration').click();
    assert.equal(await page.getByTestId('multiplication-visual-assistance').count(), 0, 'requesting the guided demonstration closes the competing visual-help chooser');
    assert.equal(await page.getByTestId('guided-demonstration').isVisible(), true, 'the requested guided demonstration is visible');
    assert.equal((await page.getByTestId('guided-demonstration').locator('p').textContent()).trim(), authoredFirstEvent.remediation.afterRepeatedErrors);
    assert.equal(await page.getByLabel('Aide simulée').inputValue(), 'intensive');
    await page.getByLabel('Aide simulée').selectOption('guided');
    await page.waitForFunction(() => /Vérification \d+ \/ \d+/.test(document.querySelector('[data-testid="multiplication-checkpoint-progress"]')?.textContent ?? ''));
    assert.equal((await pendingCheckpoint(page)).kind, 'calculation', 'guided support starts with the calculation, not with the starting-column decision');
    await page.getByLabel('Aide simulée').selectOption('independent');
    await page.waitForFunction(() => document.querySelector('[data-testid="multiplication-checkpoint-progress"]')?.textContent?.includes('1 / 1'));
    assert.match(await page.getByTestId('multiplication-checkpoint-progress').textContent(), /Vérification 1 \/ 1/);
    assert.ok(apiMethods.every(method => method === 'GET'), `synthetic review attempted a database write: ${apiMethods.join(',')}`);
    await page.close();
  }
  console.log(`PASS provider-free review: ${reviewArtifacts.length} exact CM1 artifacts, authored teacher copy/checkpoint/hints/remediation, answer concealment, intensive checkpoints and no database writes`);

  {
    const videoContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir } });
    const page = await videoContext.newPage();
    const apiMethods = [];
    await page.route('**/rest/v1/**', async route => {
      apiMethods.push(route.request().method());
      if (route.request().method() !== 'GET') return route.abort();
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/functions/v1/**', route => route.abort());
    // Guided support asks the « add the carry » decision once. A learner who then hesitates on a
    // calculation keeps guided support, so the next column asks product and carry together:
    // forgetting the carry there opens the deterministic visual help.
    await page.goto(`${base}/qa/unified-multiplication-student.html?expression=${encodeURIComponent('455 × 3')}&assistance=guided`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-intro-continue').click({ timeout: 60000 });
    await page.getByTestId('unified-checkpoint').waitFor({ timeout: 60000 });
    const unitsAnswers = await resolveEvent(page, { continueLast: true });
    assert.deepEqual(unitsAnswers.map(answered => answered.target), ['intermediate', 'decision-write-result']);
    const tensAnswers = await resolveEvent(page, {
      before: async checkpoint => {
        if (checkpoint.target !== 'carry-sum') return;
        // One slip on the addition: corrected by the learner, but no longer unaided evidence.
        await submit(page, 15);
        const remediation = page.getByTestId('unified-concept-remediation');
        assert.equal(await remediation.isVisible(), true, 'the first mistake automatically explains the concept');
        assert.match(await remediation.innerText(), /retenue.*regroupement/i);
        assert.doesNotMatch(await remediation.innerText(), /\b16\b/, 'conceptual remediation must not reveal the result');
        assert.doesNotMatch(await page.getByTestId('unified-feedback').textContent(), /^(Correct|Exact|Bravo)/);
        assert.doesNotMatch(await page.getByTestId('unified-feedback').textContent(), /\b16\b/, 'corrective feedback never contains the expected answer');
      },
      continueLast: true,
    });
    assert.deepEqual(tensAnswers.map(answered => answered.target), ['multiplication-fact', 'decision-missing-operation', 'carry-sum']);
    const hundreds = await pendingCheckpoint(page);
    assert.equal(hundreds.target, 'intermediate');
    assert.match(await page.getByTestId('unified-checkpoint-question').textContent(), /Multiplie 4 par 3, puis ajoute 1/i);
    await submit(page, 12);
    await page.getByTestId('incoming-carry-remediation').waitFor();
    assert.equal(await page.getByTestId('multiplication-visual-assistance').getAttribute('data-assistance-kind'), 'carry');
    assert.doesNotMatch(await page.getByTestId('unified-feedback').textContent(), /\b13\b/);
    await page.screenshot({ path: `${dir}/phase10c3d-forgotten-carry-1280.png`, fullPage: true });
    await page.getByRole('button', { name: 'Retenue 2', exact: true }).click();
    assert.match(await page.getByTestId('multiplication-visual-assistance').getByRole('status').textContent(), /réessaie/i);
    await page.getByRole('button', { name: 'Retenue 1', exact: true }).click();
    await page.getByTestId('carry-total-remediation').waitFor();
    await page.getByLabel('Total avec la retenue').fill('12');
    await page.getByRole('button', { name: 'Vérifier le total' }).click();
    assert.match(await page.getByTestId('multiplication-visual-assistance').getByRole('status').textContent(), /Recompte les éléments/i);
    await page.getByLabel('Total avec la retenue').fill('13');
    await page.getByRole('button', { name: 'Vérifier le total' }).click();
    await page.getByTestId('place-value-exchange').waitFor();
    assert.equal(await page.getByTestId('ten-place-units').locator('[aria-hidden="true"]').count(), 10);
    await page.getByRole('button', { name: /Échanger 10 unités/ }).click();
    assert.match(await page.getByTestId('place-value-exchange').textContent(), /1 retenue\(s\) formée\(s\)/);
    await page.getByRole('button', { name: 'Continuer avec la retenue' }).click();
    assert.match(await page.getByTestId('unified-feedback').textContent(), /^Réussi avec l’aide visuelle\. Tu peux continuer\./);
    assert.match(await page.getByTestId('unified-explain-tutor-session').getAttribute('data-synthetic-evidence'), /^assisted_success:assisted:/, 'success with the visual help is assisted, never independent');
    await page.getByTestId('unified-primary-continue').click();
    await completeGuidedJourney(page);
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '455 × 3 = 1365');
    assert.ok(apiMethods.every(method => method === 'GET'), `synthetic remediation wrote learner data: ${apiMethods.join(',')}`);
    await page.close();
    await videoContext.close();
    const videoPath = await page.video()?.path();
    if (videoPath) await fs.copyFile(videoPath, `${dir}/phase10c3d-forgotten-carry-journey.webm`);
  }

  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/functions/v1/**', route => route.abort());
    await page.goto(`${base}/dev/stuwy-explain-unified?review=${reviewArtifacts[0].artifactId}&mode=guided`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-checkpoint').waitFor();
    await stopAutoplay(page);
    await page.getByTestId('request-multiplication-visual-help').click();
    await page.getByRole('button', { name: 'Voir les groupes égaux' }).click();
    for (let group = 1; group <= 4; group += 1) {
      await page.getByRole('button', { name: `Ajouter le groupe ${group}` }).click();
      assert.equal(await page.getByTestId('equal-groups-progress').innerText(), `${group} / 4 groupes construits`);
    }
    await page.getByLabel('Nombre total dans les groupes').fill('7');
    await page.getByRole('button', { name: 'Vérifier' }).click();
    const groupsFeedback = page.getByTestId('multiplication-visual-assistance').getByRole('status');
    assert.match(await groupsFeedback.innerText(), /Chaque groupe contient 3 objets/);
    assert.doesNotMatch(await groupsFeedback.innerText(), /\b12\b/);
    assert.equal(await page.getByTestId('place-value-exchange').count(), 0, 'wrong group total must not advance the visual activity');
    await page.screenshot({ path: `${dir}/phase10c3d-equal-groups-390.png`, fullPage: true });
    await page.getByLabel('Nombre total dans les groupes').fill('12');
    await page.getByRole('button', { name: 'Vérifier' }).click();
    await page.getByTestId('place-value-exchange').waitFor();
    await page.getByRole('button', { name: /Échanger 10 unités/ }).click();
    await page.getByRole('button', { name: 'Continuer avec la retenue' }).click();
    assert.match(await page.getByTestId('unified-feedback').textContent(), /^Réussi avec l’aide visuelle\. Tu peux continuer\./);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.close();
  }
  {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/functions/v1/**', route => route.abort());
    await page.goto(`${base}/dev/stuwy-explain-unified?review=${reviewArtifacts[1].artifactId}&mode=guided`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-checkpoint').waitFor();
    await stopAutoplay(page);
    await page.getByTestId('request-multiplication-visual-help').click();
    await page.getByRole('button', { name: 'Repérer la colonne du résultat' }).click();
    await page.getByRole('button', { name: 'Colonne centaines' }).click();
    assert.match(await page.getByTestId('multiplication-visual-assistance').getByRole('status').textContent(), /ne correspond pas/i);
    await page.getByRole('button', { name: 'Colonne unités' }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    await page.screenshot({ path: `${dir}/phase10c3d-place-value-375.png`, fullPage: true });
    await page.close();
  }
  console.log('PASS conditional remediation: forgotten carry receives deterministic visual help and place-value exchange (assisted evidence); requested equal-groups help works at 390px');

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/functions/v1/**', route => route.abort());
    await page.goto(`${base}/dev/stuwy-explain-unified?review=${reviewArtifacts[2].artifactId}&mode=intensive`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-checkpoint').waitFor();
    await stopAutoplay(page);
    // 126 × 5 with complete guidance and no mistake. The learner makes every procedural decision of
    // the first two columns (the helper checks each one is asked neutrally); having shown both
    // calculations and decisions unaided, support eases to guided from the next column, which then
    // asks product and carry together.
    const visited = await completeGuidedJourney(page);
    assert.deepEqual(visited, ['decision-start-column', 'intermediate', 'decision-write-result', 'decision-next-step', 'multiplication-fact', 'decision-missing-operation', 'carry-sum', 'decision-write-result', 'intermediate'], '126 × 5 uninterrupted intensive path');
    await page.getByTestId('unified-complete').waitFor();
    assert.equal(await page.getByTestId('multiplication-final-result').innerText(), '126 × 5 = 630');
    await page.screenshot({ path: `${dir}/phase10c3d-126x5-intensive-complete.png`, fullPage: true });
    await page.close();
  }

  for (const width of [320, 375, 390, 447, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 900 } });
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/functions/v1/**', route => route.abort());
    await page.goto(`${base}/dev/stuwy-explain-unified?review=${reviewArtifacts[2].artifactId}&mode=intensive`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-checkpoint-question').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `review selector overflow at ${width}px`);
    assert.equal((await pendingCheckpoint(page)).target, 'decision-start-column');
    assert.equal(await page.getByTestId('unified-decision-option').count(), 3, `choices not rendered at ${width}px`);
    for (const option of await page.getByTestId('unified-decision-option').all()) assert.ok(await option.isVisible(), `a choice is not visible at ${width}px`);
    assert.ok(await page.getByTestId('unified-primary-submit').isVisible(), `answer controls not visible at ${width}px`);
    assert.ok(await page.getByTestId('unified-math-board').isVisible(), `math board not visible at ${width}px`);
    await page.close();
  }
  console.log('PASS provider-free CM1 review layout at 320, 375, 390, 447, and 1280px');

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.route('**/rest/v1/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.route('**/functions/v1/**', route => route.abort());
    await page.goto(`${base}/dev/stuwy-explain-unified?review=${reviewArtifacts[0].artifactId}&mode=independent`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('unified-checkpoint-question').waitFor();
    await stopAutoplay(page);
    await submit(page, 12);
    for (let count = 0; count < 10 && await page.getByTestId('unified-complete').count() === 0; count += 1) {
      if (await page.getByTestId('unified-checkpoint').count()) {
        const question = await page.getByTestId('unified-checkpoint-question').textContent();
        if (!await submitIfAnswering(page, answerFor(question))) await advanceIfAvailable(page);
      } else {
        await advanceIfAvailable(page);
      }
    }
    await page.getByTestId('unified-complete').waitFor();
    await page.getByRole('button', { name: 'Essayer seul' }).click();
    const transferQuestion = await page.getByTestId('transfer-checkpoint').locator('h4').textContent();
    const transferOperands = transferQuestion.match(/(\d+)\s*×\s*(\d+)/);
    assert(transferOperands, `transfer question should be a concrete multiplication: ${transferQuestion}`);
    await page.getByLabel('Résultat du nouvel exercice').fill(String(Number(transferOperands[1]) * Number(transferOperands[2])));
    await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
    assert.match(await page.getByTestId('transfer-feedback').textContent(), /Réussi sans aide.*transféré/i);
    await page.getByRole('button', { name: 'Retourner à mon exercice' }).click();
    assert.equal(await page.getByTestId('simulated-original-homework').count(), 1);
    assert.match(await page.getByTestId('simulated-original-homework').textContent(), /44 × 9/);
    assert.doesNotMatch(await page.getByTestId('simulated-original-homework').textContent(), /396/);
    await page.close();
  }
  console.log('PASS simulated original-homework return: expression is restored without displaying its answer or recording learner data');
} finally {
  await browser.close();
}
