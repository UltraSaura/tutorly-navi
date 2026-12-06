// Shared helpers for the decision-based multiplication journey.
// A checkpoint is answered the way a learner would: the correct option is worked out from
// what is displayed (teacher text, board), never read from the application state.
import assert from 'node:assert/strict';

const evaluate = expression => {
  const numbers = (expression.match(/\d+/g) || []).map(Number);
  assert(numbers.length >= 2, `calculation is not readable: ${expression}`);
  return expression.includes('×') ? numbers[0] * numbers[1] + numbers.slice(2).reduce((total, value) => total + value, 0) : numbers.reduce((total, value) => total + value, 0);
};

export function correctLabel(target, context, labels) {
  const pick = predicate => {
    const found = labels.filter(predicate);
    if (found.length !== 1) throw new Error(`cannot identify the correct option for ${target}: ${labels.join(' | ')}`);
    return found[0];
  };
  if (target === 'decision-start-column') return pick(label => label === 'Les unités.');
  if (target === 'decision-write-result') {
    const total = Number(context.teacherText.match(/Tu as obtenu (\d+)/)[1]);
    const written = total % 10; const carry = Math.floor(total / 10);
    return pick(label => label.startsWith(`J’écris ${written} et je retiens ${carry} `) || new RegExp(`^J’écris ${written} aux \\S+ et ${carry} aux`).test(label));
  }
  if (target === 'decision-next-step') return pick(label => (label.startsWith('Je multiplie le chiffre des') && !label.includes('encore')) || label.startsWith('Je multiplie le nombre du haut') || label.startsWith('J’additionne les chiffres de la colonne'));
  if (target === 'decision-row-shift') return pick(label => label === `Sur une nouvelle ligne, à partir de la colonne des ${context.multiplierPlace}.`);
  if (target === 'decision-missing-operation') return pick(label => label.startsWith('J’ajoute la retenue'));
  if (target === 'decision-final-carry') return pick(label => label.startsWith('Je l’écris dans une nouvelle colonne'));
  if (target === 'decision-completion') return pick(label => label.startsWith('Rien : le calcul est terminé') || label === 'J’additionne les lignes obtenues.' || label.startsWith('Rien : toutes les colonnes sont additionnées'));
  throw new Error(`unknown decision ${target}`);
}

/** Waits for the next checkpoint or for the end of the method. Returns null at the end. */
export async function readCheckpoint(page) {
  for (let guard = 0; guard < 40; guard += 1) {
    await page.locator('[data-testid="unified-primary-submit"], [data-testid="unified-complete"], [data-testid="unified-observe-continue"], [data-testid="unified-intro-continue"]').first().waitFor();
    if (await page.getByTestId('unified-complete').count()) return null;
    if (await page.getByTestId('unified-primary-submit').count()) break;
    // A step the learner only watches: move on as they would.
    const step = await page.getByTestId('unified-step-count').innerText();
    await page.locator('[data-testid="unified-observe-continue"], [data-testid="unified-intro-continue"]').first().click();
    await page.waitForFunction(previous => document.querySelector('[data-testid="unified-step-count"]')?.textContent !== previous, step);
  }
  const checkpoint = page.getByTestId('unified-checkpoint');
  return { id: await checkpoint.getAttribute('data-checkpoint-id'), kind: await checkpoint.getAttribute('data-checkpoint-kind'), target: await checkpoint.getAttribute('data-checkpoint-target'), eventRef: await checkpoint.getAttribute('data-event-ref') };
}

export async function optionLabels(page) {
  return (await page.getByTestId('unified-decision-option').allInnerTexts()).map(text => text.replace(/\s*\(déjà essayé\)\s*/, '').trim());
}

export async function decisionContext(page) {
  const multiplier = page.locator('[data-testid="multiplier-row"] [data-active-digit="true"]');
  return {
    teacherText: await page.getByTestId('unified-teacher-text').innerText(),
    multiplierPlace: await multiplier.count() ? await multiplier.first().getAttribute('data-place-value') : null,
  };
}

export async function chooseOption(page, label) {
  await page.getByTestId('unified-decision-option').filter({ hasText: label }).click();
  await page.getByTestId('unified-primary-submit').click();
}

/** Answers the displayed checkpoint correctly, without continuing. */
export async function answerCheckpoint(page, checkpoint) {
  if (checkpoint.kind === 'decision') {
    const labels = await optionLabels(page);
    const label = correctLabel(checkpoint.target, await decisionContext(page), labels);
    await chooseOption(page, label);
    return { ...checkpoint, labels, answer: label };
  }
  const expression = (await page.getByTestId('unified-checkpoint-expression').innerText()).split('=')[0];
  const value = evaluate(expression);
  await page.getByLabel('Ta réponse').fill(String(value));
  await page.getByTestId('unified-primary-submit').click();
  return { ...checkpoint, answer: String(value) };
}

export async function continueJourney(page) {
  await page.getByTestId('unified-primary-continue').click();
}

/**
 * Answers every checkpoint until the method is finished.
 * `hooks.before` runs while the checkpoint waits for an answer, `hooks.after` once it is validated.
 */
export async function completeGuidedJourney(page, hooks = {}) {
  const visited = [];
  for (let guard = 0; guard < 120; guard += 1) {
    const checkpoint = await readCheckpoint(page);
    if (!checkpoint) return visited;
    visited.push(checkpoint.target);
    await assertStudentTurn(page, checkpoint.target);
    const snapshot = checkpoint.kind === 'decision' ? await assertDecisionPresentation(page, checkpoint) : null;
    if (hooks.before) await hooks.before(checkpoint, visited.length);
    const answered = await answerCheckpoint(page, checkpoint);
    await page.getByTestId('unified-primary-continue').waitFor();
    if (snapshot) await assertDecisionValidated(page, checkpoint, snapshot);
    if (hooks.after) await hooks.after(answered, visited.length);
    await continueJourney(page);
  }
  throw new Error(`journey did not finish: ${visited.join(', ')}`);
}

// ---------------------------------------------------------------------------
// Pedagogical invariants shared by every multiplication browser script
// ---------------------------------------------------------------------------

/** What the board has written, highlighted and announced. */
export async function boardSnapshot(page) {
  return page.evaluate(() => {
    const board = document.querySelector('[data-testid="unified-math-board"]');
    const all = selector => [...board.querySelectorAll(selector)];
    const line = board.querySelector('[data-testid="active-multiplication-calculation"], [data-testid="active-multiplication-sum"]');
    return {
      written: all('[data-testid^="partial-product-"] [data-result-position]').filter(cell => !cell.hasAttribute('data-shift-zero') && cell.textContent.trim() !== '').length + all('[data-total-digit]').length,
      carries: all('[data-carry-value]').length,
      shiftZeros: all('[data-shift-zero]').length,
      activeDigits: all('[data-active-digit="true"]').length,
      sumColumn: board.getAttribute('data-active-sum-column'),
      calculationLine: line ? line.textContent.replace(/\s+/g, ' ').trim() : null,
      announcedCarry: board.getAttribute('data-incoming-carry') ?? line?.getAttribute('data-incoming-carry') ?? null,
      incomingCarryCells: all('[data-carry-kind="incoming"], [data-carry-kind="incoming-addition"]').length,
      proposedColumns: all('[data-column-proposed]').length,
    };
  });
}

/** While a checkpoint waits for an answer the learner is told it is their turn, never to watch. */
export async function assertStudentTurn(page, label = '') {
  const state = await page.evaluate(() => {
    const visibleText = testId => [...document.querySelectorAll(`[data-testid="${testId}"]`)].filter(element => element.getBoundingClientRect().height > 0).map(element => element.textContent.trim());
    const session = document.querySelector('[data-testid="unified-explain-tutor-session"], [data-testid="unified-explain-prototype"]');
    return { turn: [...visibleText('unified-turn-label'), ...visibleText('unified-turn-inline')], cue: document.querySelector('[data-testid="unified-presentation-cue"]')?.textContent.trim(), inputActive: session?.getAttribute('data-input-active'), state: session?.getAttribute('data-presentation-state') };
  });
  assert(state.turn.includes('À toi !'), `${label}: « À toi ! » must be visible while the learner has to answer: ${JSON.stringify(state)}`);
  assert.notEqual(state.cue, 'Regarde', `${label}: « Regarde » must not be shown while the learner has to answer`);
  assert.equal(state.inputActive, 'true', `${label}: the answer area must accept input`);
}

async function guidanceText(page) {
  const parts = [];
  for (const testId of ['unified-lesson-title', 'unified-teacher-text', 'unified-checkpoint-question', 'unified-checkpoint-expression', 'unified-hint', 'unified-feedback']) {
    const element = page.getByTestId(testId);
    if (await element.count()) parts.push(await element.first().textContent());
  }
  return parts.join(' ');
}

const termsSum = line => (line.split('=')[0].match(/\d+/g) || []).map(Number);

/** A decision is asked neutrally: nothing shown or highlighted points at the correct option. */
export async function assertDecisionPresentation(page, checkpoint) {
  const label = checkpoint.target;
  assert.equal(await page.getByTestId('unified-lesson-title').innerText(), 'À toi de décider', `${label}: the title must not announce the step`);
  assert.equal(await page.getByTestId('unified-primary-submit').isDisabled(), true, `${label}: nothing can be validated before a choice is made`);
  const labels = await optionLabels(page);
  assert.equal(labels.length, 3, `${label}: three active options expected: ${labels.join(' | ')}`);
  assert.equal(new Set(labels).size, 3, `${label}: options must be distinct`);
  const correct = correctLabel(checkpoint.target, await decisionContext(page), labels);
  const snapshot = await boardSnapshot(page);
  const guidance = await guidanceText(page);
  assert(!guidance.includes(correct), `${label}: guidance discloses the correct option: ${guidance}`);
  assert(!(snapshot.calculationLine ?? '').includes(correct), `${label}: the board discloses the correct option`);
  const isSum = checkpoint.eventRef.includes(':sum:');
  if (checkpoint.target === 'decision-start-column' || checkpoint.target === 'decision-next-step') {
    assert.equal(snapshot.calculationLine, null, `${label}: no calculation is shown before the learner names the step`);
    assert.equal(snapshot.sumColumn, null, `${label}: no addition column is highlighted before the decision`);
    if (!isSum) assert.equal(snapshot.activeDigits, 0, `${label}: no digit is highlighted before the decision`);
  }
  if (checkpoint.target === 'decision-missing-operation') {
    assert.doesNotMatch(guidance, /retenue/i, `${label}: the carry must not be mentioned before the learner notices it`);
    assert.equal(snapshot.announcedCarry, null, `${label}: the board must not announce the incoming carry`);
    assert.equal(snapshot.incomingCarryCells, 0, `${label}: the carry must not be highlighted as incoming`);
    const terms = termsSum(snapshot.calculationLine);
    const shown = Number(snapshot.calculationLine.split('=')[1]);
    assert.equal(snapshot.calculationLine.includes('×') ? terms[0] * terms[1] : terms.reduce((total, value) => total + value, 0), shown, `${label}: the calculation line must show the validated part only: ${snapshot.calculationLine}`);
    assert.equal(snapshot.calculationLine.includes('×') ? terms.length : -1, snapshot.calculationLine.includes('×') ? 2 : -1, `${label}: the carry must not be part of the displayed calculation`);
  }
  return snapshot;
}

/** After a validated decision the board reacts with exactly what the decision earned. */
export async function assertDecisionValidated(page, checkpoint, before) {
  const label = checkpoint.target;
  assert.match(await page.getByTestId('unified-feedback').first().innerText(), /^Exact/, `${label}: validated choice must be confirmed`);
  const after = await boardSnapshot(page);
  if (['decision-write-result', 'decision-final-carry'].includes(checkpoint.target)) {
    assert(after.written > before.written, `${label}: the board must write the validated digit (${before.written} → ${after.written})`);
  } else {
    assert.equal(after.written, before.written, `${label}: no digit may be written by this decision`);
  }
  if (checkpoint.target === 'decision-start-column' || checkpoint.target === 'decision-next-step') {
    assert(after.activeDigits > 0 || after.sumColumn !== null, `${label}: the chosen step must be highlighted once validated`);
  }
  if (checkpoint.target === 'decision-row-shift') assert(after.shiftZeros > before.shiftZeros, `${label}: the new line must open with its placeholder zero`);
  if (checkpoint.target === 'decision-missing-operation') assert(after.announcedCarry !== null || after.incomingCarryCells > 0, `${label}: the carry joins the calculation once the learner has decided to add it`);
  return after;
}

/** The checkpoint waiting for an answer, or null (no checkpoint, or one already validated). */
export async function pendingCheckpoint(page) {
  const checkpoint = page.getByTestId('unified-checkpoint');
  if (await checkpoint.count() === 0 || await page.getByTestId('unified-primary-submit').count() === 0) return null;
  return { id: await checkpoint.getAttribute('data-checkpoint-id'), kind: await checkpoint.getAttribute('data-checkpoint-kind'), target: await checkpoint.getAttribute('data-checkpoint-target'), eventRef: await checkpoint.getAttribute('data-event-ref') };
}

/**
 * Answers every checkpoint of the current column (calculations and decisions) as a learner would.
 * The last checkpoint is left validated but not continued, so the caller can inspect the board,
 * unless `continueLast` is set. Returns the answered checkpoints.
 */
export async function resolveEvent(page, options = {}) {
  const answered = [];
  const first = await pendingCheckpoint(page);
  if (!first) return answered;
  for (let guard = 0; guard < 12; guard += 1) {
    const checkpoint = await pendingCheckpoint(page);
    if (!checkpoint || checkpoint.eventRef !== first.eventRef) break;
    await assertStudentTurn(page, checkpoint.target);
    const before = checkpoint.kind === 'decision' ? await assertDecisionPresentation(page, checkpoint) : null;
    if (options.before) await options.before(checkpoint, answered.length);
    if (options.useHint) await page.getByTestId('unified-hint-button').click();
    const result = await answerCheckpoint(page, checkpoint);
    await page.getByTestId('unified-primary-continue').waitFor();
    if (before) await assertDecisionValidated(page, checkpoint, before);
    result.teacherText = await page.getByTestId('unified-teacher-text').innerText();
    answered.push(result);
    if (options.after) await options.after(result, answered.length);
    const remaining = Number(await page.getByTestId('unified-checkpoint').getAttribute('data-remaining-in-event'));
    if (remaining === 0 && !options.continueLast) break;
    await page.getByTestId('unified-primary-continue').click();
    await page.waitForFunction(({ previous, expectNext }) => {
      const current = document.querySelector('[data-testid="unified-checkpoint"]');
      if (expectNext) return Boolean(current && current.getAttribute('data-checkpoint-id') !== previous && current.querySelector('[data-testid="unified-primary-submit"]'));
      return !current || current.getAttribute('data-checkpoint-id') !== previous;
    }, { previous: checkpoint.id, expectNext: remaining > 0 });
  }
  return answered;
}

/** Answers the decisions that only orient the learner (which column, which line) so the active column is established. */
export async function resolveOrientation(page) {
  const resolved = [];
  for (let guard = 0; guard < 4; guard += 1) {
    const checkpoint = await pendingCheckpoint(page);
    if (!checkpoint || !['decision-start-column', 'decision-next-step', 'decision-row-shift'].includes(checkpoint.target)) break;
    await assertStudentTurn(page, checkpoint.target);
    const before = await assertDecisionPresentation(page, checkpoint);
    resolved.push(await answerCheckpoint(page, checkpoint));
    await page.getByTestId('unified-primary-continue').waitFor();
    await assertDecisionValidated(page, checkpoint, before);
    await page.getByTestId('unified-primary-continue').click();
    await page.waitForFunction(previous => {
      const current = document.querySelector('[data-testid="unified-checkpoint"]');
      return Boolean(current && current.getAttribute('data-checkpoint-id') !== previous && current.querySelector('[data-testid="unified-primary-submit"]'));
    }, checkpoint.id);
  }
  return resolved;
}
