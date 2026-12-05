import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const dir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots';
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch();
const corpus = [
  [84, 7, '12', ['−7', '14', '−14', '0']],
  [347, 6, '57', ['−30', '47', '−42', '5']],
  [1256, 12, '104', ['−12', '5', '−0', '56', '−48', '8']],
];
const widths = [1440, 1280, 447, 390, 375];
let frames = 0;
async function advanceExplanation(page) {
  const continueButton = page.getByTestId('unified-primary-continue');
  if (await continueButton.isVisible().catch(() => false)) {
    await continueButton.click();
    return;
  }
  await page.getByRole('button', { name: 'Options de l’explication' }).click();
  await page.getByRole('menuitem', { name: 'Étape suivante' }).click();
}
try {
  for (const width of widths) {
    // The full Tutor entrypoint mobile viewport matrix is tested separately.
    // This script verifies division-board geometry, so hide development-only
    // selector chrome after choosing an example to avoid masking its controls.
    const height = 900;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/dev/stuwy-explain-unified`);
    let selectorChromeStyle;
    for (const [dividend, divisor, expected, finalWork] of corpus) {
      await selectorChromeStyle?.evaluate(element => element.remove());
      await page.getByRole('button', { name: `${dividend} ÷ ${divisor}`, exact: true }).click();
      selectorChromeStyle = await page.addStyleTag({ content: 'nav[aria-label="Sélection du prototype pédagogique"], [data-testid="unified-explain-prototype"] > [aria-label="Choisir un exemple"], [data-testid="unified-explain-prototype"] > div:has(#division-preview-grade) { display:none !important }' });
      await page.getByRole('button', { name: 'Options de l’explication' }).click();
      await page.getByRole('menuitem', { name: 'Arrêter la lecture' }).click();
      const board = page.getByTestId('potence-division-board');
      let firstX;
      let quotientSlots = [];
      let seen = 0;
      const progress = page.getByRole('progressbar');
      const last = Number(await progress.getAttribute('aria-valuemax'));
      for (let frame = 0; frame <= last; frame++) {
        assert.equal(Number(await progress.getAttribute('aria-valuenow')), frame);
        const data = await board.evaluate(node => {
          const byId = id => node.querySelector(`[data-testid="${id}"]`);
          const rect = element => element.getBoundingClientRect();
          const row = id => Array.from(byId(id).children);
          const separator = rect(byId('potence-vertical-separator'));
          const bar = rect(byId('potence-quotient'));
          const structure = byId('potence-structure');
          const original = row('potence-dividend-row');
          const divisor = row('potence-divisor');
          const quotient = row('potence-quotient');
          const work = Array.from(node.querySelectorAll('[data-testid^="intermediate-product-"],[data-testid^="intermediate-remainder-"]'));
          const notes = [...node.querySelectorAll('p')];
          const content = rect(byId('potence-structure').parentElement);
          const close = (a,b) => Math.abs(a-b) < 0.1;
          const aligned = cell => {
            const column = rect(original[Number(cell.dataset.column)]);
            return close(rect(cell).left, column.left) && close(rect(cell).right, column.right);
          };
          const glyphFits = cell => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            const glyph = rect(range);
            const slot = rect(cell);
            return glyph.left >= slot.left - 0.1 && glyph.right <= slot.right + 0.1 &&
              glyph.left >= content.left - 0.1 && glyph.right <= content.right + 0.1;
          };
          return {
            x: separator.left,
            left: original.every(cell => rect(cell).right <= separator.left + 0.1),
            right: [...divisor, ...quotient].every(cell => rect(cell).left >= separator.right - 0.1),
            connected: close(bar.left, separator.right) && bar.top > separator.top && bar.top < separator.bottom && parseFloat(getComputedStyle(byId('potence-quotient')).borderTopWidth) > 0,
            aligned: work.every(row => [...row.querySelectorAll('[data-column]')].every(aligned)),
            work: work.map(row => row.textContent.trim()),
            sameGrid: work.every(row => row.parentElement === structure && getComputedStyle(row).gridTemplateColumns.startsWith('subgrid')),
            continuous: close(separator.bottom, rect(structure).bottom) && work.every(row => rect(row).bottom <= separator.bottom + 0.1) &&
              (!work.length || close(rect(work[0]).top, rect(byId('potence-dividend-row')).bottom)),
            notesBelow: notes.every(note => !structure.contains(note) && rect(note).top >= rect(structure).bottom),
            noCards: !structure.querySelector('[data-testid^="division-step-"], [class*="bg-sky"]'),
            slots: quotient.map(cell => rect(cell).left),
            disjoint: [original, divisor, quotient, ...work.map(row => [...row.children])].every(cells => cells.every((cell, i) => !i || rect(cells[i-1]).right <= rect(cell).left + 0.1)),
            fits: [...original, ...divisor, ...quotient, ...work.flatMap(row => [...row.children])].every(glyphFits),
            noScroll: document.documentElement.scrollWidth === innerWidth && node.scrollWidth <= node.clientWidth,
            centered: close((rect(byId('potence-structure')).left + rect(byId('potence-structure')).right) / 2, (content.left + content.right) / 2),
            quotient: byId('potence-quotient').textContent,
            complete: byId('potence-completion')?.textContent,
          };
        });
        const label = `${dividend}÷${divisor} at ${width}px, frame ${frame}`;
        for (const key of ['left', 'right', 'connected', 'aligned', 'disjoint', 'fits', 'noScroll', 'centered', 'sameGrid', 'continuous', 'notesBelow', 'noCards']) assert(data[key], `${label}: ${key}`);
        firstX ??= data.x;
        assert(Math.abs(data.x - firstX) < 0.1, `${label}: separator moved`);
        assert.deepEqual(data.slots.slice(0, quotientSlots.length), quotientSlots, label);
        quotientSlots = data.slots;
        if (frame === 0) {
          assert.equal(data.quotient, '', label);
          assert.deepEqual(data.work, [], label);
        }
        frames++;
        if (frame === last) {
          assert.equal(seen, expected.length, label);
          assert.equal(data.quotient, expected, label);
          assert.equal(data.complete, `${dividend} = ${divisor} × ${expected} + ${dividend % divisor}`, label);
          assert.deepEqual(data.work, finalWork, label);
          if ([1280, 375].includes(width)) {
            await board.screenshot({path: `${dir}/potence-continuous-${dividend}-${width}.png`, animations: 'disabled'});
          }
          break;
        }
        if (await page.getByTestId('unified-checkpoint').count()) {
          assert.equal(data.quotient, expected.slice(0, seen), label);
          assert.equal(data.work.filter(row => row.startsWith('−')).length, seen, label);
          if (width === 375 && seen === 1) {
            await board.screenshot({path: `${dir}/potence-continuous-${dividend}-checkpoint-375.png`, animations: 'disabled'});
          }
          await page.getByLabel('Ta réponse').fill(expected[seen++]);
          await page.getByRole('button', { name: 'Valider', exact: true }).click();
        }
        await advanceExplanation(page);
      }
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px, all three divisions through completion`);
    await page.close();
  }
  console.log(`PASS ${frames} rendered frames`);
} finally {
  await browser.close();
}
