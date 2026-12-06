// Answers every checkpoint of the decision-based multiplication journey correctly.
// The correct option is worked out from what the learner sees, as a learner would.
function correctLabel(target, teacherText, labels) {
  const pick = predicate => {
    const found = labels.filter(predicate);
    if (found.length !== 1) throw new Error(`cannot identify the correct option for ${target}: ${labels.join(' | ')}`);
    return found[0];
  };
  if (target === 'decision-start-column') return pick(label => label === 'Les unités.');
  if (target === 'decision-write-result') {
    const total = Number(teacherText.match(/Tu as obtenu (\d+)/)[1]);
    const written = total % 10; const carry = Math.floor(total / 10);
    return pick(label => label.startsWith(`J’écris ${written} et je retiens ${carry} `) || new RegExp(`^J’écris ${written} aux \\S+ et ${carry} aux`).test(label));
  }
  if (target === 'decision-next-step') return pick(label => (label.startsWith('Je multiplie le chiffre des') && !label.includes('encore')) || label.startsWith('Je multiplie le nombre du haut'));
  if (target === 'decision-missing-operation') return pick(label => label.startsWith('J’ajoute la retenue'));
  if (target === 'decision-completion') return pick(label => label.startsWith('Rien : le calcul est terminé') || label === 'J’additionne les lignes obtenues.');
  throw new Error(`unknown decision ${target}`);
}

export async function completeGuidedJourney(page) {
  const visited = [];
  for (let guard = 0; guard < 80; guard += 1) {
    await page.locator('[data-testid="unified-primary-submit"], [data-testid="unified-complete"]').first().waitFor();
    if (await page.getByTestId('unified-complete').count()) return visited;
    const checkpoint = page.getByTestId('unified-checkpoint');
    const target = await checkpoint.getAttribute('data-checkpoint-target');
    visited.push(target);
    if (await checkpoint.getAttribute('data-checkpoint-kind') === 'decision') {
      const labels = (await page.getByTestId('unified-decision-option').allInnerTexts()).map(text => text.trim());
      const label = correctLabel(target, await page.getByTestId('unified-teacher-text').innerText(), labels);
      await page.getByTestId('unified-decision-option').filter({ hasText: label }).click();
    } else {
      const expression = (await page.getByTestId('unified-checkpoint-expression').innerText()).split('=')[0];
      const [left, operator, right, , carry] = expression.trim().split(/\s+/);
      const value = operator === '×' ? Number(left) * Number(right) + Number(carry ?? 0) : Number(left) + Number(right) + Number(carry ?? 0);
      await page.getByLabel('Ta réponse').fill(String(value));
    }
    await page.getByTestId('unified-primary-submit').click();
    await page.getByTestId('unified-primary-continue').click();
  }
  throw new Error(`journey did not finish: ${visited.join(', ')}`);
}
