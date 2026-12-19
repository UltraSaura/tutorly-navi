import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';
const dir = process.env.QA_SCREENSHOT_DIR || 'qa/screenshots/teacher-class-creation';
const projectRef = 'sibprjxhbxahouejygeu';
const teacherId = 'c0ffee00-0000-4000-8000-000000000002';
const mathId = 'c0ffee00-0000-4000-8000-000000000003';
const user = { id: teacherId, aud: 'authenticated', role: 'authenticated', email: 'teacher@example.test', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
try {
  for (const width of [1280, 375]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 500, hasTouch: width < 500 });
    let lists = 0;
    const creates = [];
    const errors = [];
    const workspaces = [];
    const subjectRequests = [];
    const frenchId = 'c0ffee00-0000-4000-8000-000000000004';
    // All non-local traffic is intercepted: never send synthetic accounts or writes to hosted Supabase.
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === new URL(base).origin) return route.continue();
      if (url.hostname !== projectRef + '.supabase.co') return route.abort();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*' };
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      let result = [];
      let status = 200;
      const body = request.postDataJSON() ?? {};
      switch (url.pathname) {
        case '/rest/v1/rpc/family_bootstrap': result = { isFamily: false, isGuardian: false, approvalStatus: 'approved', pinConfigured: false }; break;
        case '/rest/v1/classes': result = url.searchParams.get('id') === 'eq.class-old'
          ? { id: 'class-old', name: 'CM1 A', country_code: 'fr', level_code: 'cm1', subject_id: null, school_year: '2026-2027' }
          : { id: 'class-fixture', name: 'CM2 B', country_code: 'fr', level_code: 'cm2', subject_id: null, school_year: creates[0]?.school_year }; break;
        case '/functions/v1/class-students': result = { students: [] }; break;
        case '/rest/v1/rpc/teacher_class_subjects': {
          if (body.class_key === 'class-old') { result = body.action === 'list' ? { subjects: [], available: [] } : []; break; }
          assert.equal(body.class_key, 'class-fixture');
          subjectRequests.push(body.action);
          const input = body.input;
          if (body.action === 'list') result = { subjects: workspaces,
            available: [{ id: mathId, name: 'Mathematics' }, { id: frenchId, name: 'French' }].filter(item => !workspaces.some(w => w.subject_id === item.id && !w.archived)) };
          else if (body.action === 'add_curriculum') {
            workspaces.push({ id: 'math-workspace', subject_id: input.subject_id, name: 'Mathematics', archived: false }); result = { ok: true };
          } else if (body.action === 'add_custom') {
            workspaces.push({ id: 'custom-workspace', subject_id: null, name: input.name, archived: false }); result = { ok: true };
          } else if (body.action === 'archive' || body.action === 'restore') {
            workspaces.find(w => w.id === input.workspace_id).archived = body.action === 'archive'; result = { ok: true };
          } else if (body.action === 'homework_banks') result = [{ id: 'fixture-bank', title: 'Math homework bank' }];
          else if (body.action === 'homework_list') result = [];
          break;
        }
        case '/rest/v1/rpc/manage_class_invitation': result = { code: null, expiresAt: null }; break;
        case '/rest/v1/user_roles': result = [{ role: 'teacher' }]; break;
        case '/rest/v1/teachers': result = { id: teacherId, user_id: teacherId, department: null }; break;
        case '/rest/v1/countries': result = [{ code: 'FR', name: 'France' }, { code: 'CA', name: 'Canada' }]; break;
        case '/rest/v1/school_levels':
          result = url.searchParams.get('country_code') === 'ilike.fr'
            ? [{ level_code: 'CM2', level_name: 'CM2', sort_order: 5 }, { level_code: '6eme', level_name: '6ème', sort_order: 6 }]
            : [{ level_code: 'grade-5', level_name: 'Grade 5', sort_order: 5 }];
          break;
        case '/rest/v1/subjects': result = [{ id: mathId, name: 'Mathematics' }]; break;
        case '/rest/v1/objectives': result = [{ id: 'objective' }]; break;
        case '/auth/v1/user': result = user; break;
        case '/functions/v1/teacher-classes':
          if (body.action === 'list') { lists++; result = { classes: [...(creates.length ? [{ id: 'class-fixture', name: 'CM2 B', level_code: 'cm2', school_year: creates[0].school_year, student_count: 0 }] : []), { id: 'class-old', name: 'CM1 A', level_code: 'cm1', school_year: '2026-2027', student_count: 0 }], totalStudents: 0 }; }
          else if (body.action === 'create') {
            creates.push(body);
            result = { classId: 'class-fixture', invitation: { code: 'ABCD2345EFGH', expiresAt: null } };
            status = 201;
          } else { status = 400; result = { error: 'Invalid request' }; }
          break;
        default: if (request.headers().accept?.includes('vnd.pgrst.object+json')) result = { id: teacherId, approval_status: 'approved', user_type: 'teacher' };
      }
      return route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(result) });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ storageKey, user }) => {
      localStorage.setItem(storageKey, JSON.stringify({
        access_token: 'qa.access-token', refresh_token: 'qa-refresh-token', token_type: 'bearer',
        expires_at: Math.floor(Date.now() / 1000) + 3600, user,
      }));
      localStorage.setItem('lang', 'en');
      localStorage.setItem('languageManuallySet', 'true');
    }, { storageKey: `sb-${projectRef}-auth-token`, user });
    await page.goto(`${base}/auth`, { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/teacher', { timeout: 30000 });
    await page.getByText('Total Classes', { exact: true }).waitFor({ timeout: 30000 });
    assert.ok(lists > 0, 'dashboard requests classes with explicit list action');
    const openNav = async () => {
      if (width < 500) await page.getByRole('button', { name: 'Teacher navigation' }).click();
      return page.getByRole('navigation', { name: 'Teacher navigation' });
    };
    let nav = await openNav();
    await nav.getByRole('link', { name: /CM1 A/ }).click();
    await page.waitForURL('**/teacher/classes/class-old');
    await page.getByRole('heading', { name: 'CM1 A' }).waitFor();
    nav = await openNav();
    await nav.getByRole('link', { name: 'New Class' }).click();
    await page.waitForURL('**/teacher/classes?create=1');
    const country = page.locator('#class-country');
    const level = page.locator('#class-level');
    const subject = page.locator('#class-subject');
    const submit = page.getByRole('button', { name: 'Create Class', exact: true });
    await country.locator('option[value="fr"]').waitFor({ state: 'attached' });
    await country.selectOption('fr');
    await level.locator('option[value="6eme"]').waitFor({ state: 'attached' });
    await level.selectOption('6eme');
    await subject.locator(`option[value="${mathId}"]`).waitFor({ state: 'attached' });
    assert.equal(await submit.isDisabled(), true);
    await subject.selectOption(mathId);
    assert.equal(await submit.isEnabled(), true);
    await page.screenshot({ path: `${dir}/secondary-${width}.png`, fullPage: true });
    await country.selectOption('ca');
    await level.locator('option[value="grade-5"]').waitFor({ state: 'attached' });
    assert.equal(await level.inputValue(), '');
    assert.equal(await subject.inputValue(), '');
    await country.selectOption('fr');
    await level.locator('option[value="cm2"]').waitFor({ state: 'attached' });
    await level.selectOption('cm2');
    assert.equal(await subject.innerText(), 'All subjects');
    await page.locator('#class-name').fill('CM2 B');
    const year = page.locator('#class-year');
    const currentStart = await page.evaluate(() => {
      const now = new Date();
      return now.getFullYear() - (now.getMonth() < 8 ? 1 : 0);
    });
    assert.equal(await year.inputValue(), String(currentStart), 'current school year is selected by default');
    const chosenStart = currentStart + 1;
    await year.selectOption(String(chosenStart));
    assert.equal(await year.locator('option:checked').innerText(), `${chosenStart}-${chosenStart + 1}`);
    await page.screenshot({ path: `${dir}/primary-${width}.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no horizontal overflow');
    await submit.click();
    await page.getByText('Class created.', { exact: true }).waitFor();
    assert.deepEqual(creates, [{ action: 'create', name: 'CM2 B', country_code: 'fr', level_code: 'cm2', subject_id: null, school_year: `${chosenStart}-${chosenStart + 1}` }]);
    await page.getByText('ABCD2345EFGH', { exact: true }).waitFor();
    nav = await openNav();
    await nav.getByRole('link', { name: /CM2 B/ }).waitFor();
    assert.match((await nav.locator('ul a').allTextContents())[0], /CM1 A/);
    await page.screenshot({ path: `${dir}/navigation-${width}.png`, fullPage: true });
    if (width < 500) await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Open class' }).click();
    await page.getByRole('heading', { name: 'CM2 B' }).waitFor();
    await page.screenshot({ path: `${dir}/overview-${width}.png`, fullPage: true });
    await page.getByRole('tab', { name: 'Students', exact: true }).click();
    await page.getByText('Class Roster', { exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Communication', exact: true }).click();
    await page.getByRole('tab', { name: 'Classwork', exact: true }).click();
    await page.getByText('Class subjects', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Add subject', exact: true }).click();
    await page.getByLabel('Subject', { exact: true }).selectOption(mathId);
    await page.getByRole('button', { name: 'Add subject', exact: true }).last().click();
    await page.getByRole('button', { name: 'Mathematics', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Add subject', exact: true }).click();
    await page.getByLabel('Subject type').selectOption('custom');
    await page.getByLabel('Subject name').fill('Art Studio');
    await page.getByRole('button', { name: 'Add subject', exact: true }).last().click();
    await page.getByRole('button', { name: 'Art Studio Custom subject' }).waitFor();
    await page.getByRole('button', { name: 'Mathematics', exact: true }).click();
    await page.getByText('Class homework — Mathematics', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'New homework', exact: true }).click();
    await page.getByLabel('Quiz bank').locator('option[value="fixture-bank"]').waitFor({ state: 'attached' });
    assert.ok(subjectRequests.includes('homework_banks'));
    assert.equal(await page.getByRole('button', { name: 'Art Studio Custom subject' }).isDisabled(), true);
    await page.getByRole('tab', { name: 'Students', exact: true }).click();
    await page.getByRole('tab', { name: 'Classwork', exact: true }).click();
    await page.getByLabel('Quiz bank').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Art Studio Custom subject' }).isDisabled(), true);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Art Studio Custom subject' }).click();
    await page.getByText('Class homework — Art Studio', { exact: true }).waitFor();
    await page.screenshot({ path: `${dir}/subject-workspaces-${width}.png`, fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'subject workspace no horizontal overflow');
    assert.equal(creates.length, 1, 'subjects never create additional classes');
    assert.deepEqual(errors, [], 'no browser runtime errors');
    console.log(`PASS: ${width}px — teacher login, class listing, curriculum, secondary subject, primary all subjects, invitation`);
    await context.close();
  }
} finally { await browser.close(); }
