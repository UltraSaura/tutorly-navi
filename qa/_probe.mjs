import { chromium } from 'playwright';
import { answerCheckpoint, pendingCheckpoint, optionLabels } from './decision-journey/helper.mjs';
const url = process.argv[2]; const w = +(process.argv[3]||1280); const h = +(process.argv[4]||900);
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(`${url.startsWith('http') ? url : 'http://127.0.0.1:8080' + url}`);
await page.getByTestId('unified-teacher-text').waitFor({ timeout: 60000 });
const t = async id => (await page.getByTestId(id).count()) ? (await page.getByTestId(id).first().textContent()).replace(/\s+/g,' ').trim() : null;
const dump = async tag => { const cp = await pendingCheckpoint(page); console.log(`--- ${tag}\n teacher[${await page.getByTestId('unified-teacher-text').getAttribute('data-content-source')}]: ${await t('unified-teacher-text')}\n title: ${await t('unified-lesson-title')} | prov: ${await t('teaching-content-provenance')} | mode: ${await t('multiplication-assistance-mode')} | step: ${await t('unified-step-count')}\n cp: ${cp ? cp.kind+' '+cp.target+' '+cp.eventRef : null} | q: ${await t('unified-checkpoint-question')} | expr: ${await t('unified-checkpoint-expression')}\n options: ${(await optionLabels(page)).join(' | ')}\n feedback: ${await t('unified-feedback')} | line: ${await t('active-multiplication-calculation')} | pp0: ${await t('partial-product-0')} | carries: ${await page.locator('[data-carry-value]').evaluateAll(c=>c.map(x=>x.getAttribute('data-carry-kind')+':'+x.getAttribute('data-carry-value')+'@'+x.getAttribute('data-position')).join(','))}\n buttons: ${(await page.getByRole('button').allInnerTexts()).filter(Boolean).join(' / ').slice(0,300)}`); };
await page.getByTestId('unified-checkpoint').waitFor({ timeout: 30000 }); await dump('start');
for (let i = 0; i < 14; i++) {
  const cp = await pendingCheckpoint(page);
  if (!cp) { if (await page.getByTestId('unified-primary-continue').count()) { await page.getByTestId('unified-primary-continue').click(); } else if (await page.getByTestId('unified-observe-continue').count()) { await page.getByTestId('unified-observe-continue').click(); } else { await dump('no checkpoint, stop'); break; } await page.waitForTimeout(400); await dump(`after continue ${i}`); continue; }
  await answerCheckpoint(page, cp); await page.getByTestId('unified-primary-continue').waitFor(); await dump(`answered ${cp.target}`);
}
await browser.close();
