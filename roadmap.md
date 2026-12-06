# Server-side key-point false positives

- [x] Reject only complete textual explanation copies, genuinely duplicate points and meaningless points; preserve geometry/time contracts and generation limits.
- [x] 815 Vitest and 18 mocked handler tests passed, automatic build OK and whitespace checks clean; deployed only generate-lesson-content to staging sibprjxhbxahouejygeu (source SHA-256 52c8227d25e6897a2dc9086527b71da091ca4c3b126525fdcbaa6e6357059a19). No generation or data writes.

# Level 1 triangle instructions

- [x] Make rectangle and triangle coverage explicit in the initial geometry response, without changing validators or time-topic requirements.
- [x] Test complete/missing/incomplete triangle output and no-write rejection using fake providers; 808 Vitest tests and 16 mocked handler tests passed, automatic build OK, whitespace checks clean.

# Level 4 JSON boundary

- [x] Reproduce valid JSON corruption from French quotation marks and parse verbatim before legacy cleanup; the historical raw provider response remains unavailable.
- [x] Add level-four malformed-output/no-write and valid-output regressions; 805 Vitest tests and 15 mocked handler tests passed, automatic build OK, whitespace checks clean.

# Geometry key-point duplicate refinement

- [x] Reproduce bulk angle false positive without providers and remove remaining content/key-point ratio-only rejection.
- [x] Run provider-free regression suite for the remaining bulk overlap fix.

- [x] Use normalized statement/copy detection for key-point pairs; preserve geometry and time contracts.
- [x] Add provider-free geometry, duplicate, no-save, and exact five-topic Batch 2 regressions.
- [x] Run the full test suite and whitespace checks; inspect automatic TypeScript/build results (801/801 passed; automatic build OK).
- [ ] Commit on lowercase practice (blocked: Git state is managed by Lovable; workspace is an edit branch).

# Key-point instructions fix

- [x] Strengthen staging instructions and examples; retain strict duplicate validation and clarify diagnostics.
- [x] Add provider-free regressions for duplicates, distinct statements, and no save after rejection.
- [x] Run tests and check preview diagnostics and whitespace (785/785 passed; automatic checks build OK; git diff --check clean).
- [ ] Commit on lowercase practice (blocked: Git state is managed by Lovable).

# Controlled staging Batch 2

- [x] Read-only verification of the five requested UUID/title pairs: all fr/cm2, zero existing versions or drafts.
- [ ] Confirm lowercase practice source and authenticated staging admin/RLS access (blocked: workspace is a Lovable edit branch; staging authentication is externally managed).
- [ ] Generate only the five requested topics and report per-level results (blocked by branch and authenticated admin prechecks; no generation started).

# Decision-based multiplication & Tutor-entry stabilization (2026-12-06)

- [x] Fix guided-demonstration continuation state reset (`5a41bcbc`) in `UnifiedExplainPrototypePage.tsx`.
- [x] Add `networkidle` wait, 30s route timeout, and trace/screenshot failure diagnostics (`f97bd164`) in `qa/tutor-entry-browser.mjs`.
- [x] Verify `qa/tutor-entry-browser.mjs`, `qa/unified-explain-mobile-browser.mjs`, and `qa/decision-journey-browser.mjs` on clean provider-free Tutor server (`http://127.0.0.1:8095`): all PASS.
- [ ] Authenticated staging learner acceptance on protected preview (pending separate manual/authenticated run).

- [x] Analyse integration/stuwy-interactive-lessons history and docs; report latest update and next steps.
- [x] Fix runtime-breaking missing imports (Tutor interactive session buttons, Maths practice page) and activity type narrowing (270 → 78 type errors).
- [x] Remaining 78 type-only errors fixed (0 left); full suite 1442/1442 passed.

# Selected security findings (Dec 5, 2026)

- [x] Apply only the four non-contextual navigation, prompt-assignment and explanation-access fixes.
- [x] Read-only database regressions passed; anonymous reads returned no rows for all four tables; fresh scan no longer reports these four findings and management was called. Preview build OK.
- [ ] Verify signed-in administrator and learner access (blocked: this external Supabase project cannot supply a test session).
- [ ] Restrict the remaining 17 selected shared-content findings (blocked on user approval of changes affecting curriculum, quizzes, exams and feature settings).

# Agent handover: hosted CI and mobile acceptance (Dec 5, 2026)

- [x] Synchronise with integration HEAD 96a1e595; read AGENTS.md, roadmap, north star, math standard, QA harness and workflow.
- [x] Regenerate package-lock.json (531 additions, no removals; bun.lock untouched); clean `npm ci` exits 0.
- [x] Fix stale multiplication renderer browser test (compact options menu) and 42px coordinate arrow buttons (now 44px minimum).
- [x] Fix small-phone layout: board no longer spills over the answer card after feedback; keypad, feedback and Indice stay on screen at 375×667 and above; add bounding-rectangle regressions for post-answer, hint and keypad states.
- [x] Results: Vitest 163 files / 1442 tests; app typecheck 0 errors; production build OK; 12 browser scripts all pass.
- [ ] Hosted CI rerun on the new commit (cannot be triggered or read from this workspace).
- [ ] Read docs/STUWY_PROJECT_LEDGER.md and record this delivery there (blocked: branch docs/stuwy-project-ledger is not on this workspace's remote).
- [ ] Product decision: at 320×568 with keypad open plus a three-line correction and a hint, the answer card still scrolls.
- [ ] Authenticated learner acceptance (not claimable from synthetic fixtures).

# Unified Explain in the Lovable preview (Dec 6, 2026)

- [x] Runtime cause confirmed: the Lovable preview runs in development mode, so the hostname guard already passes; `VITE_UNIFIED_TUTOR_EXPLAIN_ENABLED` was unset (`feature_flag_disabled`) and the session was English (`language_not_supported`).
- [x] Enable the flag through `.env.development` only; production build verified to compile the flag to false. No hostname allowlist, language rule, engine, schema or RLS change.
- [ ] Signed-in acceptance of 23 × 4 → 90 → Afficher l'explication at 402×720 (blocked: no session can be created for this user-managed Supabase project; the product owner must test in French).

# Teacher–student dialogue standard (Dec 6, 2026)

- [x] Presentation states (Regarde / À toi ! / Bien joué · Réessayons ensemble / Continuons) derived from the session and shown with an icon and text.
- [x] Multiplication: contextual teacher lines, named student action, place-value consequence after a validated answer, targeted or neutral retry feedback, completion praise — all generated from engine steps; authored artifacts keep priority.
- [x] Dialogue unit tests, five multiplication/Tutor browser suites and a phone-size student journey (47 × 3) pass.
- [x] Addition and subtraction: contextual lead (carry reminder, exchange explained, exchange through an empty column), named action, integrated expression, place-value consequence, established-mistake or neutral retry feedback, completion praise; watched columns show the calculation with what is written. Division: validated-answer feedback states the product and what is left. 1478 Vitest, six browser suites and a phone-size subtraction journey (326 − 157) pass.
- [x] Fixed the column board showing the digits of addition/subtraction operands in reverse order.
- [ ] Extend the same dialogue to fractions, decimals, algebra, functions and geometry sessions (separate session components with their own wording); addition/subtraction still ask the learner only at the units column.
- [ ] Signed-in Tutor acceptance with a real CM1 learner (blocked: no test session on this external Supabase project).
- [ ] Unify the teacher card and answer card into one canvas (needs the "Premium Unified Mathematical Canvas" brief, which is not in this project).

# Decision-based guided multiplication (Dec 6, 2026)

- [x] Decision checkpoints on the existing adaptive checkpoint architecture (shared `decisionCheckpoint.ts`); multiplication journey A–I generated from the engine.
- [x] Board, title and teacher text wait for the validated decision; no advance mention of the carry.
- [x] Support levels: intensive = every decision, guided = each carry decision once, independent = unchanged.
- [x] Evidence: procedural decisions separated from calculations through existing event kinds and metadata; no schema change.
- [x] Choices shown inside the learning surface (no yellow card); verified at 320×568 and 402×720 in the synthetic simple and grouped Tutor flows.
- [ ] Extend decisions to the addition of partial products, then addition, subtraction and division (waits on owner review of the multiplication reference).
- [x] Phone suite `qa/unified-explain-mobile-browser.mjs` updated to the new journey (32 checks pass); Tutor entry suite passes unchanged; new `qa/decision-journey/acceptance.py` passes.
- [ ] Rewrite the three older multiplication scripts (`unified-multiplication-student`, `-renderer`, `unified-teaching`): they still type the column total directly and stop at the first carry decision.
- [ ] Signed-in learner acceptance, hosted CI results and the project ledger entry (not reachable from this workspace).

# Decision-based multiplication: acceptance and completion (Dec 6, 2026 — parked mid-way)

- [x] Engine and dialogue: decisions for the new line and its shift, adding the lines, addition carries, a carry left at the end and final completion (24 × 13, 206 × 14, zeros, equal digits); unit tests added.
- [x] Pedagogy: « Regarde » no longer shown during the learner's turn; exhausting the choices opens an explanation recorded as guided; a mirrored option equal to the right answer is dropped; « À toi ! » stays visible on short phones.
- [x] Board: touchable columns for the first decision (same answer state as the listed choices), placeholder zero on shifted lines, compact layout on phones while adding the lines.
- [x] Support: guided follows the kinds of decision that were difficult; support is not reduced on calculations alone; a « Continuer » button on steps the learner only watches (was a dead end).
- [ ] Run and debug the new `qa/decision-journey-browser.mjs` (written, never run); then delete `qa/decision-journey/acceptance.py` and `walker.py`.
- [ ] Update `qa/unified-teaching-browser.mjs`, `unified-multiplication-renderer-browser.mjs` and `unified-multiplication-student-browser.mjs` with `resolveEvent`/`resolveOrientation` from `qa/decision-journey/helper.mjs` (still failing; student script expects `+24`, now `+240`).
- [ ] Add the journey and dialogue tests and the new browser script to `.github/workflows/explanation-v2-qa.yml` (Tutor step, port 8090).
- [ ] Full Vitest, typecheck, lint, build, all browser scripts, screenshots and recordings; update `docs/STUWY_DECISION_BASED_LEARNING.md` and AGENTS.md.
- [ ] Hosted CI, protected preview and signed-in learner acceptance (not reachable from this workspace).
