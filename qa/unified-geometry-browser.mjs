import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const dir = 'qa/screenshots';
await mkdir(dir, { recursive: true });
try {
  for (const width of [1280, 447, 390, 375, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/dev/stuwy-explain-unified`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /distance AB = 5/ }).waitFor();
    await page.getByRole('button', { name: /Géométrie · distance AB = 5/ }).click();
    await page.getByTestId('unified-geometry-artifact-session').waitFor();
    assert.match(await page.getByTestId('geometry-authored-intro').innerText(), /triangle rectangle/);
    assert.match(await page.getByTestId('geometry-authored-checkpoint').innerText(), /Quelle longueur/);
    const answer = page.getByLabel('Ta réponse');
    await answer.fill('5');
    await page.getByRole('button', { name: 'Déplacer le point à droite', exact: true }).click();
    await page.getByTestId('geometry-exploration-notice').waitFor();
    assert.equal(await answer.inputValue(), '');
    assert.equal(await answer.isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Vérifier', exact: true }).isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: /Indice/ }).isDisabled(), true);
    assert.equal(await page.getByTestId('geometry-authored-completion').count(), 0);
    await page.getByRole('button', { name: 'Revenir à la figure de départ' }).click();
    assert.equal(await answer.isDisabled(), false);
    assert.equal(await page.getByTestId('geometry-exploration-notice').count(), 0);
    await answer.fill('0');
    await page.getByRole('button', { name: 'Vérifier' }).click();
    assert.match(await page.getByTestId('geometry-interaction-activity').getByRole('status').innerText(), /Compare le carré de la longueur avec la somme des carrés des deux écarts/);
    await page.getByRole('button', { name: /Indice/ }).click();
    assert.match(await page.getByTestId('geometry-interaction-activity').getByRole('status').innerText(), /écarts perpendiculaires/);
    await answer.fill('5');
    await page.getByRole('button', { name: 'Vérifier' }).click();
    await page.getByTestId('geometry-authored-completion').waitFor();
    assert.match(await page.getByTestId('geometry-authored-completion').innerText(), /Retourner à l’exercice original/);
    assert.equal(await page.evaluate(() => document.querySelector('nav')?.scrollWidth), await page.evaluate(() => document.querySelector('nav')?.clientWidth), `prototype selector overflows at ${width}px`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `unexpected horizontal overflow at ${width}px`);
    assert.deepEqual(errors, [], `browser errors at ${width}px`);
    await page.screenshot({ path: `${dir}/phase8-geometry-distance-${width}.png`, fullPage: true });
    await page.close();
  }

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`${base}/dev/stuwy-explain-unified`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /area:rectangle\(4,3\)/ }).waitFor();
  for (const [label, expectedText] of [
    [/Géométrie · area:rectangle\(4,3\)/, 'Relier aire et dimensions'],
    [/Géométrie · volume:3x4x5/, 'Comprendre le volume du pavé droit'],
    [/Géométrie · net-face-count:6/, 'Relier un patron à un solide'],
    [/Géométrie · symétrie axiale axe x=1/, 'Construire le symétrique axial'],
    [/Géométrie · pythagoras:3,4,5/, 'Vérifier une relation de Pythagore'],
  ]) {
    await page.getByRole('button', { name: label }).click();
    await page.getByTestId('unified-geometry-artifact-session').waitFor();
    await page.getByRole('heading', { level: 1, name: expectedText }).waitFor();
  }
  await page.screenshot({ path: `${dir}/phase8-geometry-theorem-desktop.png`, fullPage: true });
  await page.close();
} finally {
  await browser.close();
}
console.log('PASS: geometry artifact learner flow, remediation, hint, completion, six families and responsive widths');
