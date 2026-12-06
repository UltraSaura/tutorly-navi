"""Decision-based guided multiplication: browser acceptance.

Run: python3 qa/decision-journey/acceptance.py
Needs the app dev server (QA_BASE_URL, default http://localhost:8080) and the synthetic Tutor entry
(QA_TUTOR_URL, default http://127.0.0.1:8090, started with
`VITE_UNIFIED_TUTOR_EXPLAIN_ENABLED=true npx vite --config qa/tutor-entry.vite.config.ts`).
No learner account, provider call or database write is involved.
"""
import asyncio, sys, re, shutil
from pathlib import Path
from playwright.async_api import async_playwright, expect
sys.path.insert(0, str(Path(__file__).parent))
from walker import *
import os
OUT = Path(os.environ.get("QA_SCREENSHOT_DIR", "/tmp/qa-shots/decision-journey"))
S = OUT / "screenshots"; S.mkdir(parents=True, exist_ok=True)
V = OUT / "videos"; V.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15_000)
import os
TUTOR = os.environ.get("QA_TUTOR_URL", "http://127.0.0.1:8090") + "/qa/tutor-entry.html"
DEV = os.environ.get("QA_BASE_URL", "http://localhost:8080") + "/dev/stuwy-explain-unified"

async def open_tutor(context, flow):
    page = await context.new_page()
    page.on("pageerror", lambda e: print("PAGEERROR:", e))
    await page.goto(f"{TUTOR}?flow={flow}&answer=4", wait_until="domcontentloaded")
    name = "Afficher l'explication" if flow == 'simple' else 'Explication question a'
    await page.get_by_role("button", name=name).click()
    await expect(page.get_by_test_id('unified-explain-tutor-session')).to_be_visible()
    return page

async def assert_in_viewport(page, label):
    vp = page.viewport_size
    ids = ['unified-teacher-text', 'unified-math-board', 'unified-checkpoint-question', 'unified-primary-submit', 'unified-hint-button']
    boxes = []
    for i in ids: boxes.append((i, await page.get_by_test_id(i).bounding_box()))
    opts = page.get_by_test_id('unified-decision-option')
    for n in range(await opts.count()): boxes.append((f'option{n}', await opts.nth(n).bounding_box()))
    for name, box in boxes:
        assert box, (label, name, 'not rendered')
        assert box['x'] >= 0 and box['y'] >= 0 and box['x'] + box['width'] <= vp['width'] + 0.5 and box['y'] + box['height'] <= vp['height'] + 0.5, (label, name, box, vp)
        if name.startswith('option') or name in ('unified-primary-submit', 'unified-hint-button'):
            assert box['height'] >= 40, (label, name, box)
    # board and choices do not overlap
    board = dict(boxes)['unified-math-board']; first = dict(boxes).get('option0')
    if first: assert board['y'] + board['height'] <= first['y'] + 0.5, (label, 'board overlaps choices', board, first)
    assert await page.evaluate("document.documentElement.scrollWidth") == vp['width'], (label, 'horizontal overflow')

async def simple_flow(browser):
    context = await browser.new_context(viewport={"width": 402, "height": 720}, reduced_motion='reduce')
    page = await open_tutor(context, 'simple')
    try:
        board = page.get_by_test_id('unified-math-board')
        calc = page.get_by_test_id('active-multiplication-calculation')
        # B — calculate
        cp, kind, target = await checkpoint_state(page)
        assert (kind, target) == ('calculation', 'intermediate'), (kind, target)
        await answer_calculation(page)
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Exact ! 3 × 4 = 12.')
        await continue_(page)
        # C — decide what to do with 12 units; nothing is written yet
        cp, kind, target = await checkpoint_state(page)
        assert (kind, target) == ('decision', 'decision-write-result')
        await expect(page.get_by_test_id('unified-teacher-text')).to_have_text('Tu as obtenu 12 unités.')
        await expect(page.locator('[data-testid="partial-product-0"]')).to_have_count(0)
        await expect(page.locator('[data-testid="multiplication-carry-row"] [data-carry-value]')).to_have_count(0)
        await expect(page.get_by_test_id('unified-primary-submit')).to_be_disabled()
        await assert_in_viewport(page, 'simple 402 write decision')
        await page.screenshot(path=str(S/"simple-402-01-decision.png"))
        print('ok: decision shown with board, nothing written before the choice')
        # wrong decision: contextual question, no reveal
        await choose(page, 'J’écris 12 dans la colonne des unités.')
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Combien de chiffres peut-on écrire dans une seule colonne du résultat ?')
        await expect(page.get_by_test_id('unified-decision-option').filter(has_text='J’écris 12 dans').locator('input')).to_be_disabled()
        await expect(page.locator('[data-testid="partial-product-0"]')).to_have_count(0)
        await expect(page.get_by_test_id('unified-primary-continue')).to_have_count(0)
        await assert_in_viewport(page, 'simple 402 after wrong decision')
        await page.screenshot(path=str(S/"simple-402-02-wrong-decision.png"))
        print('ok: wrong decision gives a contextual question and reveals nothing')
        # hint
        await page.get_by_test_id('unified-hint-button').click()
        await expect(page.get_by_test_id('unified-hint')).to_have_text('Une colonne du résultat ne contient qu’un seul chiffre.')
        # visual help: place-value exchange on the board area
        await page.get_by_test_id('request-multiplication-visual-help').click()
        await expect(page.get_by_test_id('place-value-exchange')).to_be_visible()
        await expect(page.get_by_test_id('exchange-total')).to_have_text('Tu as 12 unités à écrire.')
        await page.screenshot(path=str(S/"simple-402-03-visual-help.png"))
        await page.get_by_role('button', name=re.compile('^Échanger 10 unités')).click()
        await page.get_by_role('button', name='Continuer avec la retenue').click()
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Aide terminée. Regarde les choix et décide à nouveau.')
        await expect(page.locator('[data-testid="partial-product-0"]')).to_have_count(0)
        print('ok: hint and visual help support the decision without resolving it')
        # corrected decision → the board reacts
        await choose(page, 'J’écris 2 et je retiens 1 dizaine.')
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Exact ! 12 unités, c’est 1 dizaine et 2 unités.')
        await expect(page.locator('[data-testid="partial-product-0"] [data-result-position="0"]')).to_have_text('2')
        await expect(page.locator('[data-testid="multiplication-carry-row"] [data-carry-value="1"]')).to_have_count(1)
        await page.screenshot(path=str(S/"simple-402-04-board-reacts.png"))
        print('ok: after the corrected decision the board writes 2 and the carry 1')
        await continue_(page)
        # D — the learner needed help, so support increases: the next operation becomes their decision
        cp, kind, target = await checkpoint_state(page)
        assert target == 'decision-next-step', target
        await expect(page.get_by_test_id('unified-lesson-title')).to_have_text('À toi de décider')
        await expect(board.locator('[data-active-digit]')).to_have_count(0)
        await expect(calc).to_have_count(0)
        await assert_in_viewport(page, 'simple 402 next step')
        await page.screenshot(path=str(S/"simple-402-04b-next-step.png"))
        await choose(page, 'Je multiplie le chiffre des dizaines par 4.')
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Exact ! On multiplie maintenant le chiffre des dizaines.')
        await expect(board.locator('[data-testid="multiplicand-row"] [data-active-digit][data-place-value="dizaines"]')).to_have_count(1)
        print('ok: the tens column is highlighted only after the learner names the next step')
        await continue_(page)
        # E — product of the tens, carry not announced
        cp, kind, target = await checkpoint_state(page)
        assert target == 'multiplication-fact'
        await expect(calc).to_have_text('3 × 4 = ?')
        for tid in ['unified-teacher-text', 'unified-checkpoint-question', 'unified-checkpoint-expression', 'unified-lesson-title']:
            text = await page.get_by_test_id(tid).inner_text()
            assert 'retenue' not in text.lower() and '+' not in text, (tid, text)
        await answer_calculation(page)
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Exact ! 3 × 4 = 12.')
        await continue_(page)
        # F — identify the missing operation
        cp, kind, target = await checkpoint_state(page)
        assert target == 'decision-missing-operation'
        await expect(calc).to_have_text('3 × 4 = 12')
        await assert_in_viewport(page, 'simple 402 missing operation')
        await page.screenshot(path=str(S/"simple-402-05-missing-operation.png"))
        await choose(page, 'J’écris directement 12.')
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Regarde au-dessus de cette colonne : tout a-t-il été compté ?')
        await choose(page, 'Je multiplie encore par 4.')
        await expect(page.get_by_test_id('show-guided-demonstration')).to_be_visible()
        await page.screenshot(path=str(S/"simple-402-06-two-wrong-demonstration-offered.png"))
        await choose(page, 'J’ajoute la retenue de 1.')
        await expect(page.get_by_test_id('unified-feedback')).to_contain_text('Exact ! La retenue de 1')
        await expect(calc).to_contain_text('3 × 4 + 1 = ?')
        print('ok: carry is found by the learner; repeated difficulty offers a demonstration')
        await continue_(page)
        # G
        cp, kind, target = await checkpoint_state(page)
        assert target == 'carry-sum'
        await expect(page.get_by_test_id('unified-checkpoint-expression')).to_have_text('12 + 1 = ?')
        await answer_calculation(page)
        await expect(page.get_by_test_id('unified-feedback')).to_have_text('Exact ! 12 + 1 = 13.')
        await expect(page.locator('[data-testid="partial-product-0"] [data-result-position="1"]')).to_have_text('')
        await continue_(page)
        # H — place 13 tens
        cp, kind, target = await checkpoint_state(page)
        assert target == 'decision-write-result', target
        await expect(page.get_by_test_id('unified-checkpoint-question')).to_have_text('Comment écris-tu 13 dizaines dans le résultat ?')
        await assert_in_viewport(page, 'simple 402 place 13 tens')
        await page.screenshot(path=str(S/"simple-402-06b-place-result.png"))
        await choose(page, 'J’écris 3 aux dizaines et 1 aux centaines.')
        await expect(page.locator('[data-testid="partial-product-0"] [data-result-position="1"]')).to_have_text('3')
        await expect(page.locator('[data-testid="partial-product-0"] [data-result-position="2"]')).to_have_text('1')
        await continue_(page)
        # I — recognise that the calculation is complete
        cp, kind, target = await checkpoint_state(page)
        assert target == 'decision-completion', target
        await assert_in_viewport(page, 'simple 402 completion')
        await choose(page, 'Rien : le calcul est terminé, je lis le résultat.')
        await continue_(page)
        await expect(page.get_by_test_id('unified-complete')).to_be_visible()
        await expect(page.get_by_test_id('multiplication-final-result')).to_have_text('33 × 4 = 132')
        await page.screenshot(path=str(S/"simple-402-07-complete.png"))
        # independent transfer
        await page.get_by_role('button', name='Essayer seul').click()
        heading = await page.get_by_test_id('transfer-checkpoint').get_by_role('heading').inner_text()
        left, right = map(int, re.findall(r'\d+', heading)[:2])
        assert (left, right) not in [(33, 4), (23, 4)], heading
        field = page.get_by_label('Résultat du nouvel exercice')
        await field.fill(str(left * right)); await page.get_by_role('button', name='Vérifier').click()
        await expect(page.get_by_test_id('transfer-feedback')).to_contain_text('Réussi sans aide')
        await page.screenshot(path=str(S/"simple-402-08-transfer.png"))
        print('ok: similar example completed and independent transfer', heading)
        # back to the homework without the answer (23 × 4 = 92)
        await page.get_by_test_id('retry-original-homework').click()
        await expect(page.get_by_test_id('unified-explain-tutor-session')).to_have_count(0)
        body = await page.locator('body').inner_text()
        assert not re.search(r'(?<!\d)92(?!\d)', body), 'homework answer leaked'
        await page.screenshot(path=str(S/"simple-402-09-back-to-homework.png"))
        print('ok: returned to the homework without its answer')
    except Exception:
        print("FAILED simple at", page.url); print((await page.locator("body").aria_snapshot())[:2500]); await page.screenshot(path=str(S/"failure.png")); raise
    await context.close()

async def grouped_flow(browser, width, height, record=False):
    context = await browser.new_context(viewport={"width": width, "height": height}, reduced_motion='reduce', **({"record_video_dir": str(V), "record_video_size": {"width": width, "height": height}} if record else {}))
    page = await open_tutor(context, 'grouped')
    try:
        async def check(page, kind, target, i):
            if kind == 'decision':
                await assert_in_viewport(page, f'grouped {width}x{height} {target}')
                await page.screenshot(path=str(S/f"grouped-{width}-{i:02d}-{target}.png"))
        visited = await walk_to_end(page, check)
        assert visited == ['intermediate', 'decision-write-result', 'multiplication-fact', 'decision-missing-operation', 'carry-sum'], visited
        await page.screenshot(path=str(S/f"grouped-{width}-complete.png"))
        print(f'ok: grouped flow {width}x{height}: choices, board and action visible together at every decision')
    except Exception:
        print("FAILED grouped at", page.url); print((await page.locator("body").aria_snapshot())[:2500]); await page.screenshot(path=str(S/"failure.png")); raise
    await context.close()
    if record:
        video = await page.video.path(); shutil.copy(video, V / f"grouped-{width}x{height}.webm")

async def keyboard_flow(browser):
    context = await browser.new_context(viewport={"width": 320, "height": 568})
    page = await open_tutor(context, 'simple')
    try:
        await answer_calculation(page); await continue_(page)
        await checkpoint_state(page)
        await assert_in_viewport(page, 'simple 320 write decision')
        first = page.get_by_test_id('unified-decision-option').first.locator('input')
        await first.focus()
        await page.keyboard.press('Space')
        await page.keyboard.press('ArrowDown')
        await expect(page.get_by_test_id('unified-decision-option').nth(1).locator('input')).to_be_checked()
        await page.keyboard.press('Enter')
        await expect(page.get_by_test_id('unified-feedback')).to_contain_text('Exact !')
        await page.screenshot(path=str(S/"keyboard-320-decision-validated.png"))
        print('ok: decision made with the keyboard only at 320x568')
    except Exception:
        print("FAILED keyboard at", page.url); print((await page.locator("body").aria_snapshot())[:2500]); await page.screenshot(path=str(S/"failure.png")); raise
    await context.close()

async def reference_flow(browser):
    """33 × 4 with full support, from step A, on the development page."""
    context = await browser.new_context(viewport={"width": 1280, "height": 1800}, reduced_motion='reduce')
    page = await context.new_page()
    page.on("pageerror", lambda e: print("PAGEERROR:", e))
    try:
        await page.goto(DEV, wait_until="domcontentloaded")
        await expect(page.get_by_test_id('unified-primary-submit')).to_be_visible()
        await page.get_by_role('button', name='Options de l’explication').click()
        await page.get_by_role('menuitem', name='Plus d’aide').click()
        await page.keyboard.press('Escape')
        cp, kind, target = await checkpoint_state(page)
        assert target == 'decision-start-column', target
        board = page.get_by_test_id('unified-math-board')
        await expect(board.locator('[data-active-digit]')).to_have_count(0)
        await expect(page.get_by_test_id('unified-lesson-title')).to_have_text('À toi de décider')
        labels = await option_labels(page)
        assert sorted(labels) == ['Les dizaines.', 'Les unités.', 'Peu importe.'], labels
        await page.get_by_test_id('unified-explain-prototype').screenshot(path=str(S/"reference-01-start-column.png"))
        await choose(page, 'Peu importe.')
        await expect(page.get_by_test_id('unified-feedback')).to_contain_text('L’ordre compte')
        await expect(board.locator('[data-active-digit]')).to_have_count(0)
        await choose(page, 'Les unités.')
        await expect(board.locator('[data-testid="multiplicand-row"] [data-active-digit][data-place-value="unités"]')).to_have_count(1)
        await page.get_by_test_id('unified-explain-prototype').screenshot(path=str(S/"reference-02-units-highlighted.png"))
        await continue_(page)
        visited = ['decision-start-column'] + await walk_to_end(page)
        expected = ['decision-start-column', 'intermediate', 'decision-write-result', 'decision-next-step', 'multiplication-fact', 'decision-missing-operation', 'carry-sum', 'decision-write-result', 'decision-completion']
        assert visited == expected, visited
        await expect(page.get_by_test_id('multiplication-final-result')).to_have_text('33 × 4 = 132')
        print('ok: reference journey A to I for 33 × 4 with full support')
    except Exception:
        print("FAILED reference at", page.url); print((await page.locator("body").aria_snapshot())[:2500]); await page.screenshot(path=str(S/"failure.png")); raise
    await context.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        await reference_flow(b)
        if os.environ.get('ONLY') == 'reference': return
        await simple_flow(b)
        await grouped_flow(b, 320, 568)
        await grouped_flow(b, 402, 720, record=True)
        await keyboard_flow(b)
        await b.close()
asyncio.run(main())
