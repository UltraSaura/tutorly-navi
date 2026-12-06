import re
from playwright.async_api import expect

def correct_label(target, teacher_text, labels):
    def pick(pred):
        found = [l for l in labels if pred(l)]
        assert len(found) == 1, (target, labels, found)
        return found[0]
    if target == 'decision-start-column':
        return pick(lambda l: l == 'Les unités.')
    if target == 'decision-write-result':
        total = int(re.search(r'Tu as obtenu (\d+)', teacher_text).group(1))
        w, c = total % 10, total // 10
        return pick(lambda l: l.startswith(f'J’écris {w} et je retiens {c} ') or re.match(rf'J’écris {w} aux \S+ et {c} aux', l) is not None)
    if target == 'decision-next-step':
        return pick(lambda l: (l.startswith('Je multiplie le chiffre des') and 'encore' not in l) or l.startswith('Je multiplie le nombre du haut'))
    if target == 'decision-missing-operation':
        return pick(lambda l: l.startswith('J’ajoute la retenue'))
    if target == 'decision-completion':
        return pick(lambda l: l.startswith('Rien : le calcul est terminé') or l == 'J’additionne les lignes obtenues.')
    raise AssertionError(target)

async def checkpoint_state(page):
    cp = page.get_by_test_id('unified-checkpoint')
    await expect(cp).to_be_visible()
    await expect(page.get_by_test_id('unified-primary-submit')).to_be_visible()
    return cp, await cp.get_attribute('data-checkpoint-kind'), await cp.get_attribute('data-checkpoint-target')

async def answer_calculation(page, wrong=False):
    expr = (await page.get_by_test_id('unified-checkpoint-expression').inner_text()).split('=')[0]
    value = eval(expr.replace('×', '*').replace('−', '-'))
    await page.get_by_test_id('unified-answer-input').fill(str(value + (1 if wrong else 0)))
    await page.get_by_test_id('unified-primary-submit').click()
    return value

async def choose(page, label):
    await page.get_by_test_id('unified-decision-option').filter(has_text=label).click()
    await page.get_by_test_id('unified-primary-submit').click()

async def option_labels(page):
    opts = page.get_by_test_id('unified-decision-option')
    await expect(opts.first).to_be_visible()
    return [t.strip() for t in await opts.all_inner_texts()]

async def answer_decision(page, target):
    teacher = await page.get_by_test_id('unified-teacher-text').inner_text()
    labels = await option_labels(page)
    label = correct_label(target, teacher, labels)
    await choose(page, label)
    return label, labels

async def continue_(page):
    await expect(page.get_by_test_id('unified-primary-continue')).to_be_visible()
    await page.get_by_test_id('unified-primary-continue').click()

async def walk_to_end(page, on_checkpoint=None, log=None):
    """Answers every checkpoint correctly until the completion card shows. Returns visited targets."""
    visited = []
    session = page.locator('[data-testid="unified-explain-tutor-session"], [data-testid="unified-explain-prototype"]')
    for _ in range(80):
        await expect(page.locator('[data-testid="unified-primary-submit"], [data-testid="unified-complete"]').first).to_be_visible()
        if await page.get_by_test_id('unified-complete').count():
            return visited
        cp, kind, target = await checkpoint_state(page)
        visited.append(target)
        if on_checkpoint: await on_checkpoint(page, kind, target, len(visited))
        if kind == 'decision': await answer_decision(page, target)
        else: await answer_calculation(page)
        await continue_(page)
    raise AssertionError('journey did not finish: ' + str(visited))
