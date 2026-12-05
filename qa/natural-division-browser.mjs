import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const dir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots';
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch();
const corpus = [
  ['84 ÷ 7', 84, 7, 1, 0],
  ['347 ÷ 6', 347, 6, 5, 6],
  ['1256 ÷ 12', 1256, 12, 1, 0],
];

try {
  for (const width of [1280, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/dev/stuwy-explain-unified`);
    const teacher = page.getByTestId('unified-teacher-text');
    const next = page.getByRole('button', { name: 'Suivant', exact: true });
    const checkpoint = page.getByTestId('unified-checkpoint');
    const progress = page.getByRole('progressbar');
    const board = page.getByTestId('potence-division-board');
    let arrowChecked = false;
    let selectorChromeStyle;
    const selectExpression = async label => {
      await selectorChromeStyle?.evaluate(element => element.remove());
      await page.getByRole('button', { name: label, exact: true }).click();
      selectorChromeStyle = await page.addStyleTag({ content: 'nav[aria-label="Sélection du prototype pédagogique"], [data-testid="unified-explain-prototype"] > [aria-label="Choisir un exemple"] { display:none !important }' });
    };
    const advance = async () => {
      const continueButton = page.getByTestId('unified-primary-continue');
      if (await continueButton.isVisible().catch(() => false)) return continueButton.click();
      if (await next.isVisible().catch(() => false)) return next.click();
      await page.getByRole('button', { name: 'Options de l’explication' }).click();
      await page.getByRole('menuitem', { name: 'Étape suivante' }).click();
    };
    const submit = async answer => {
      await page.getByLabel('Ta réponse').fill(String(answer));
      await page.getByRole('button', { name: 'Valider', exact: true }).click();
    };
    for (const [label, dividend, divisor, correct, wrong] of corpus) {
      const open = async () => {
        await selectExpression(label);
        await page.getByRole('button', { name: 'Options de l’explication' }).click();
        await page.getByRole('menuitem', { name: 'Arrêter la lecture' }).click();
      };
      await open();
      if (dividend === 347) {
        const grade = page.getByLabel('Profil de démonstration');
        const cm2 = await teacher.textContent();
        await grade.selectOption('CM1');
        assert.match(await teacher.textContent(), /jetons/);
        assert.notEqual(await teacher.textContent(), cm2);
        await grade.selectOption('CM2');
        assert.equal(await teacher.textContent(), cm2);
      }
      while (!(await checkpoint.count())) await advance();
      assert.equal(await board.getByTestId('potence-quotient').textContent(), '');
      const at = await progress.getAttribute('aria-valuenow');
      await submit(wrong);
      assert.match(await page.getByTestId('unified-feedback').textContent(), /plus petite|plus grande/);
      assert.equal(await progress.getAttribute('aria-valuenow'), at);
      await page.getByRole('button', { name: /Indice/ }).click();
      const firstHint = await page.getByTestId('unified-hint').textContent();
      await page.getByRole('button', { name: /Indice/ }).click();
      assert.notEqual(await page.getByTestId('unified-hint').textContent(), firstHint);
      await page.getByRole('button', { name: 'Je ne comprends pas la méthode' }).click();
      await page.getByRole('button', { name: 'Ajouter un jeton par part' }).click();
      assert.match(await page.getByTestId('division-method-help').textContent(), new RegExp(`${divisor} jetons distribués`));
      await page.getByText(`Table de ${divisor}`, { exact: true }).click();
      await page.getByRole('button', { name: `Essayer 2 × ${divisor}` }).click();
      await page.getByText(`2 × ${divisor} = ${2 * divisor}`, { exact: true }).waitFor();
      assert.equal(await board.getByTestId('potence-quotient').textContent(), '');
      await checkpoint.screenshot({path: `${dir}/division-teaching-${dividend}-${width}.png`, animations: 'disabled'});
      await submit(wrong);
      await page.getByRole('button', { name: 'Voir une démonstration guidée' }).click();
      assert.match(await page.getByTestId('guided-demonstration').textContent(), /jetons ont été distribués/);
      await submit(correct);
      assert.equal(await page.getByTestId('unified-primary-continue').isVisible(), true);
      await advance();
      await open();
      while (!(await checkpoint.count())) await advance();
      await submit(correct);
      await page.getByRole('button', { name: 'Poursuivre en autonomie' }).click();
      const end = Number(await progress.getAttribute('aria-valuemax'));
      for (let frame = Number(await progress.getAttribute('aria-valuenow')); frame < end; frame++) {
        assert.equal(await checkpoint.count(), 0);
        const arrow = page.getByTestId('bring-down-arrow');
        if (dividend === 84 && await arrow.count()) {
          const geometry = await arrow.evaluate(node => {
            const grid = node.parentElement;
            const source = grid.querySelector('[data-testid="potence-dividend-row"] [data-column="1"]');
            const destination = grid.querySelector('[data-testid="bring-down-digit"]');
            const from = source.getBoundingClientRect();
            const to = destination.getBoundingClientRect();
            const line = node.getBoundingClientRect();
            return {
              centerAligned: Math.abs((from.left + from.right) / 2 - (line.left + line.right) / 2) < 0.1 &&
                Math.abs((to.left + to.right) / 2 - (line.left + line.right) / 2) < 0.1,
              descends: line.top >= from.bottom - 1 && line.bottom >= to.top && line.bottom <= to.bottom,
              text: destination.textContent,
            };
          });
          assert.deepEqual(geometry, {centerAligned: true, descends: true, text: '4'});
          const travel = await arrow.evaluate(node => {
            const digit = node.querySelector('text');
            const svg = digit.ownerSVGElement;
            svg.pauseAnimations();
            svg.setCurrentTime(0.1);
            const start = digit.getBBox().y;
            svg.setCurrentTime(0.55);
            const distance = digit.getBBox().y - start;
            svg.setCurrentTime(0.28);
            return distance;
          });
          assert(travel > 0, 'the digit must move down its column');
          arrowChecked = true;
          assert.match(await teacher.textContent(), /descend le 4/);
          await board.screenshot({path: `${dir}/division-bring-down-84-${width}.png`});
          await advance();
          assert.equal(await arrow.count(), 0);
        } else {
          await advance();
        }
      }
      await page.getByTestId('unified-complete').waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    assert(arrowChecked);
    await selectExpression('347 ÷ 6');
    await checkpoint.waitFor({ timeout: 5000 });
    const pausedAt = await progress.getAttribute('aria-valuenow');
    await page.clock.install();
    await page.clock.fastForward(1800);
    assert.equal(await progress.getAttribute('aria-valuenow'), pausedAt);
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px, all three divisions with quick, incorrect, method and table paths`);
    await page.close();
  }
} finally {
  await browser.close();
}
