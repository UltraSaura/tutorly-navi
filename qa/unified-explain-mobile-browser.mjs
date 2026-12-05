import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8090';
const output = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/mobile-first-unified-explain';
const videos = path.join(output, 'videos');
await fs.mkdir(videos, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });

async function openTutor(context, flow = 'simple', width = 402, height = 720) {
  const page = await context.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/qa/tutor-entry.html?flow=${flow}&answer=4`, { waitUntil: 'domcontentloaded' });
  if (flow === 'simple') await page.getByRole('button', { name: "Afficher l'explication" }).click();
  else await page.getByRole('button', { name: 'Explication question a' }).click();
  await page.getByTestId('unified-explain-tutor-session').waitFor({ timeout: 15000 });
  await page.getByTestId('unified-checkpoint').waitFor({ timeout: 15000 });
  assert.equal(await page.getByTestId('unified-tutor-explanation-routing').getAttribute('data-route'), 'unified');
  return { page, errors };
}

async function assertEssentialContentInViewport(page, width, height) {
  const result = await page.evaluate(() => {
    const selectors = [
      '[data-testid="unified-explain-tutor-session"]',
      '[data-testid="unified-teacher-text"]',
      '[data-testid="unified-math-board"]',
      '[data-testid="unified-checkpoint-question"]',
      '[data-testid="unified-answer-input"]',
      '[data-testid="unified-hint-button"]',
      '[data-testid="unified-primary-submit"]',
    ];
    return {
      dimensions: [innerWidth, innerHeight],
      page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      scrollLock: { html: getComputedStyle(document.documentElement).overflow, body: getComputedStyle(document.body).overflow, y: scrollY },
      items: selectors.map(selector => {
        const element = document.querySelector(selector);
        const rect = element?.getBoundingClientRect();
        return { selector, present: Boolean(element), visible: Boolean(element && getComputedStyle(element).display !== 'none' && rect?.width && rect?.height), x: rect?.x, y: rect?.y, right: rect?.right, bottom: rect?.bottom };
      }),
      root: (() => {
        const element = document.querySelector('[data-testid="unified-explain-tutor-session"]');
        return { scroll: element?.scrollHeight, client: element?.clientHeight };
      })(),
      checkpoint: (() => {
        const element = document.querySelector('[data-testid="unified-checkpoint"]');
        return { scroll: element?.scrollHeight, client: element?.clientHeight };
      })(),
      mathBoard: (() => {
        const element = document.querySelector('[data-testid="unified-math-board"]');
        return { scroll: element?.scrollHeight, client: element?.clientHeight };
      })(),
    };
  });
  assert.deepEqual(result.dimensions, [width, height]);
  assert.equal(result.page[0], width, `horizontal page overflow at ${width}×${height}`);
  assert.equal(result.scrollLock.html, 'hidden', `document scrolling must be locked by the open explanation modal at ${width}×${height}`);
  assert.equal(result.scrollLock.body, 'hidden', `background scrolling must be locked at ${width}×${height}`);
  assert.equal(result.scrollLock.y, 0, `page unexpectedly scrolled at ${width}×${height}`);
  assert.equal(result.root.scroll, result.root.client, `learning sheet scroll at ${width}×${height}`);
  assert(result.checkpoint.scroll <= result.checkpoint.client + 1, `checkpoint must fit without its own scroll at ${width}×${height}`);
  assert(result.mathBoard.scroll <= result.mathBoard.client + 1, `mathematical board content is clipped at ${width}×${height}: ${JSON.stringify(result.mathBoard)}`);
  for (const item of result.items) {
    assert(item.present && item.visible, `${item.selector} missing/hidden at ${width}×${height}: ${JSON.stringify(item)}`);
    assert(item.x >= -1 && item.right <= width + 1 && item.y >= -1 && item.bottom <= height + 1, `${item.selector} clipped at ${width}×${height}: ${JSON.stringify(item)}`);
  }
  if (width < 768) {
    const teacher = result.items.find(item => item.selector.includes('unified-teacher-text'));
    const board = result.items.find(item => item.selector.includes('unified-math-board'));
    const question = result.items.find(item => item.selector.includes('unified-checkpoint-question'));
    assert(teacher.bottom <= board.y + 1 && board.bottom <= question.y + 1, `teacher/board/question order overlaps at ${width}×${height}`);
  }
  return result;
}

async function captureJourney(name, run) {
  const context = await browser.newContext({ viewport: { width: 402, height: 720 }, reducedMotion: 'reduce', recordVideo: { dir: videos, size: { width: 402, height: 720 } } });
  const { page, errors } = await openTutor(context);
  try {
    await run(page);
    assert.deepEqual(errors, [], `${name} page errors`);
    await page.waitForTimeout(250);
  } catch (error) {
    await page.screenshot({ path: path.join(output, `${name}-failure.png`) }).catch(() => undefined);
    throw error;
  }
  const recording = page.video();
  await context.close();
  if (recording) await recording.saveAs(path.join(videos, `${name}.webm`));
  console.log(`PASS recorded ${name}`);
}

try {
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [402, 720], [447, 900], [1280, 800], [1440, 900]]) {
    for (const flow of ['simple', 'grouped']) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      const { page, errors } = await openTutor(context, flow, width, height);
      await assertEssentialContentInViewport(page, width, height);
      if (width === 320 || width === 402) await page.screenshot({ path: path.join(output, `${flow}-${width}x${height}-checkpoint.png`), fullPage: false });
      assert.deepEqual(errors, [], `${flow} ${width}×${height} browser errors`);
      console.log(`PASS ${flow} Tutor entry is scroll-free at ${width}×${height}`);
      await context.close();
    }
  }

  // After a response the board reveals carries/results and the answer card
  // gains feedback and hints. Measure real rectangles in those states too: the
  // board may not spill over the answer card and nothing may leave the screen.
  const measureState = (page, testIds) => page.evaluate(ids => {
    const rectOf = id => {
      const element = document.querySelector(`[data-testid="${id}"]`);
      if (!element || !element.getClientRects().length) return null;
      const rect = element.getBoundingClientRect();
      const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return { id, x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, reachable: Boolean(top && (element === top || element.contains(top) || top.contains(element))) };
    };
    const size = id => { const element = document.querySelector(`[data-testid="${id}"]`); return element ? { scroll: element.scrollHeight, client: element.clientHeight } : null; };
    return { viewport: [innerWidth, innerHeight], items: ids.map(id => rectOf(id) ?? { id, missing: true }), board: rectOf('unified-math-board'), card: rectOf('unified-checkpoint'), boardSize: size('unified-math-board'), cardSize: size('unified-checkpoint'), sheet: size('unified-explain-tutor-session') };
  }, testIds);
  const assertStateFits = (state, label) => {
    const [width, height] = state.viewport;
    for (const item of state.items) {
      assert(!item.missing, `${item.id} missing: ${label}`);
      assert(item.x >= -1 && item.right <= width + 1 && item.y >= -1 && item.bottom <= height + 1, `${item.id} outside the screen: ${label} ${JSON.stringify(item)}`);
      assert(item.reachable, `${item.id} covered by another element: ${label}`);
    }
    assert(state.board.bottom <= state.card.y + 1, `board overlaps the answer card: ${label}`);
    assert(state.boardSize.scroll <= state.boardSize.client + 1, `board content clipped: ${label} ${JSON.stringify(state.boardSize)}`);
    assert(state.cardSize.scroll <= state.cardSize.client + 1, `answer card needs scrolling: ${label} ${JSON.stringify(state.cardSize)}`);
    assert.equal(state.sheet.scroll, state.sheet.client, `learning sheet scroll: ${label}`);
  };
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [402, 720], [447, 900]]) {
    for (const flow of ['simple', 'grouped']) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      const label = state => `${flow} ${width}×${height} ${state}`;
      const always = ['unified-teacher-text', 'unified-math-board', 'unified-checkpoint-question', 'unified-hint-button'];
      let { page, errors } = await openTutor(context, flow, width, height);
      await page.getByLabel('Ta réponse').fill('12');
      await page.getByTestId('unified-primary-submit').click();
      await page.getByTestId('unified-primary-continue').waitFor();
      assertStateFits(await measureState(page, [...always, 'unified-feedback', 'unified-primary-continue']), label('correct feedback'));
      await page.getByTestId('unified-primary-continue').click({ timeout: 5000 });
      assert.deepEqual(errors, [], label('errors after a correct answer'));
      await page.close();

      ({ page, errors } = await openTutor(context, flow, width, height));
      await page.getByLabel('Ta réponse').fill('7');
      await page.getByTestId('unified-primary-submit').click();
      await page.getByTestId('unified-feedback').waitFor();
      await page.getByTestId('unified-hint-button').click();
      await page.getByTestId('unified-hint').waitFor();
      assertStateFits(await measureState(page, [...always, 'unified-answer-input', 'unified-primary-submit', 'unified-feedback', 'unified-hint']), label('incorrect feedback with hint'));
      await page.getByTestId('toggle-numeric-keypad').click();
      await page.getByTestId('unified-numeric-keypad').waitFor();
      // Known limit: on a 320×568 screen the keypad, a three-line correction
      // and a hint cannot all fit; the answer card scrolls there. The keypad,
      // answer field and Valider must still be on screen.
      if (height > 568) assertStateFits(await measureState(page, [...always, 'unified-answer-input', 'unified-primary-submit', 'unified-numeric-keypad', 'unified-feedback', 'unified-hint']), label('keypad with feedback and hint'));
      else {
        const state = await measureState(page, ['unified-teacher-text', 'unified-math-board', 'unified-checkpoint-question', 'unified-answer-input', 'unified-primary-submit', 'unified-numeric-keypad']);
        for (const item of state.items) assert(!item.missing && item.bottom <= height + 1 && item.right <= width + 1 && item.reachable, `${item.id} not usable: ${label('keypad')}`);
        assert(state.board.bottom <= state.card.y + 1, `board overlaps the answer card: ${label('keypad')}`);
      }
      assert.deepEqual(errors, [], label('errors after an incorrect answer'));
      console.log(`PASS ${flow} Tutor entry keeps feedback, hint and keypad states on screen at ${width}×${height}`);
      await context.close();
    }
  }

  // The actual Tutor route exposes the same answer, hints, visual remediation,
  // and transfer state machine; these runs use provider-free synthetic context.
  await captureJourney('01-correct-answer', async page => {
    await page.getByLabel('Ta réponse').fill('12');
    await page.getByTestId('unified-primary-submit').click();
    assert.equal(await page.getByTestId('unified-feedback').isVisible(), true);
    await page.getByTestId('unified-primary-continue').click();
  });

  await captureJourney('02-incorrect-answer-and-hint', async page => {
    await page.getByLabel('Ta réponse').fill('7');
    await page.getByTestId('unified-primary-submit').click();
    assert.equal(await page.getByTestId('unified-feedback').isVisible(), true);
    await page.getByTestId('unified-hint-button').click();
    assert.equal(await page.getByTestId('unified-hint').isVisible(), true);
    await assertEssentialContentInViewport(page, 402, 720);
  });

  await captureJourney('03-interactive-visual-remediation', async page => {
    await page.getByTestId('request-multiplication-visual-help').click();
    await page.getByRole('button', { name: 'Voir les groupes égaux' }).click();
    for (let group = 1; group <= 4; group += 1) await page.getByRole('button', { name: `Ajouter le groupe ${group}` }).click();
    await page.getByLabel('Nombre total dans les groupes').fill('12');
    await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
    await page.getByRole('button', { name: /Échanger 10 unités/ }).click();
    await page.getByRole('button', { name: 'Continuer avec la retenue' }).click();
    assert.equal(await page.getByTestId('unified-primary-continue').isVisible(), true);
  });

  await captureJourney('04-guided-demonstration', async page => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await page.getByLabel('Ta réponse').fill('7');
      await page.getByTestId('unified-primary-submit').click();
    }
    await page.getByTestId('show-guided-demonstration').click();
    assert.equal(await page.getByTestId('guided-demonstration').isVisible(), true);
    await page.getByRole('button', { name: 'J’ai compris, continuer' }).click();
  });

  await captureJourney('05-integrated-numeric-keypad', async page => {
    await page.getByTestId('toggle-numeric-keypad').click();
    assert.equal(await page.getByTestId('unified-answer-input').getAttribute('inputmode'), 'none');
    assert.notEqual(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')), 'unified-answer-input', 'opening the custom keypad must not focus the native numeric input');
    await page.getByRole('button', { name: 'Effacer la réponse' }).click();
    await page.getByRole('button', { name: 'Saisir 1' }).click();
    await page.getByRole('button', { name: 'Supprimer le dernier chiffre' }).click();
    assert.equal(await page.getByTestId('unified-answer-input').inputValue(), '');
    await page.getByRole('button', { name: 'Saisir 1' }).click();
    await page.getByRole('button', { name: 'Saisir 2' }).click();
    assert.equal(await page.getByTestId('unified-answer-input').inputValue(), '12');
    await assertEssentialContentInViewport(page, 402, 720);
    await page.screenshot({ path: path.join(output, 'keypad-402x720.png'), fullPage: false });
    await page.getByTestId('unified-primary-submit').click();
    await page.getByTestId('unified-primary-continue').click();
  });

  // Secondary controls stay available without taking space from the checkpoint.
  {
    const context = await browser.newContext({ viewport: { width: 402, height: 720 }, reducedMotion: 'reduce' });
    const { page, errors } = await openTutor(context);
    await page.getByRole('button', { name: /Options/ }).click();
    for (const label of ['Recommencer', 'Étape précédente', 'Étape suivante', 'Plus d’aide']) {
      assert.equal(await page.getByRole('menuitem', { name: new RegExp(label) }).isVisible(), true, `${label} should be available in the options menu`);
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('menuitem', { name: 'Recommencer' }).count(), 0);
    assert.deepEqual(errors, [], 'options menu browser errors');
    await context.close();
    console.log('PASS secondary controls are in the accessible options menu');
  }

  await captureJourney('06-transfer-exercise', async page => {
    for (const expected of ['12', '13']) {
      await page.getByLabel('Ta réponse').fill(expected);
      await page.getByTestId('unified-primary-submit').click();
      await page.getByTestId('unified-primary-continue').click();
    }
    await page.getByTestId('unified-complete').waitFor();
    await page.getByRole('button', { name: 'Essayer seul', exact: true }).click();
    await page.getByTestId('transfer-checkpoint').waitFor();
    assert.equal(await page.getByLabel('Résultat du nouvel exercice').isVisible(), true);
  });

  await captureJourney('07-return-to-original-homework', async page => {
    for (const expected of ['12', '13']) {
      await page.getByLabel('Ta réponse').fill(expected);
      await page.getByTestId('unified-primary-submit').click();
      await page.getByTestId('unified-primary-continue').click();
    }
    await page.getByTestId('unified-complete').waitFor();
    await page.getByTestId('retry-original-homework').click();
    assert.equal(await page.getByTestId('unified-tutor-explanation-routing').count(), 0);
  });
} finally {
  await browser.close();
}
