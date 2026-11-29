# STUWY / TUTORLY — LIVING PROJECT LEDGER
**Version:** 1.0  
**Last reconciled:** 2026-11-26  
**Owner:** Product owner + ChatGPT/Work/Codex implementation team  
**Repository:** https://github.com/UltraSaura/tutorly-navi  
**Ledger branch:** docs/stuwy-project-ledger  
**Purpose:** Durable handover across chats, design reviews, GitHub branches, Work sessions, and releases.

> **IMPORTANT:** This ledger is a living coordination document, not proof that a feature is deployed. It must be reconciled against GitHub, the target branch, Vercel, and the real application before marking an implementation complete. A screenshot is evidence of a UI state, not of end-to-end correctness. **Do not overwrite or silently revise the canonical product architecture.**

## 0. HOW TO USE THIS FILE IN A NEW CHAT

1. Open this document from the GitHub link in the handover section below. Read the entire current ledger.
2. Read the canonical product architecture: TUTORLY_FINAL_PRODUCT_AND_ADAPTIVE_ARCHITECTURE.md (available in project source material; verify whether present in repository).
3. Ask GitHub for current branch heads, latest commits, PRs, changed files, and test/deployment status before making implementation claims.
4. Identify the exact workstream (V1 stabilization, Explanation V2, Universal Tutor V2, or shared learning architecture). **Never merge branches by assumption.**
5. Continue the first actionable item in Section 8, respecting gates and the user's latest direction.
6. At the end of every meaningful task, update this ledger in the SAME documentation branch, append a dated changelog entry, and give the user one stable link.
7. If a new chat has no GitHub access, use a downloaded copy of this file, update it explicitly, and ask for GitHub connection or for the revised file to be committed. Do not claim remote updates that did not happen.

**Single permanent handover URL:**  
https://github.com/UltraSaura/tutorly-navi/blob/docs/stuwy-project-ledger/docs/STUWY_PROJECT_LEDGER.md

**Read-first instruction for any new ChatGPT Work session:**  
"Open docs/STUWY_PROJECT_LEDGER.md on branch docs/stuwy-project-ledger in UltraSaura/tutorly-navi. Read the current ledger and the canonical Tutorly architecture. Verify live GitHub branch and preview status. Continue only the current approved workstream, keep production protected, and update the ledger with evidence, decisions, blockers, and next actions before stopping."

## 1. STATUS LEGEND AND EVIDENCE RULES

- **IDEA** — suggestion, not yet approved.
- **APPROVED / PLANNED** — product direction agreed; no claim of implementation.
- **IN PROGRESS** — work reported or demonstrated but not fully accepted.
- **IMPLEMENTED — UNVERIFIED** — code reportedly exists; not independently checked against current commit and browser.
- **DEMO REVIEWED** — the user saw a particular prototype state; not proof of deployment.
- **ACCEPTED** — user explicitly approved the specific delivered behavior after evidence.
- **BLOCKED** — dependency prevents next action.
- **DONE** — merged/deployed/tested to the specified target and accepted. Always name the target.
- **UNKNOWN / VERIFY** — do not invent completion.

Every task entry must contain: task ID, workstream, status, target branch, commit SHA (if known), preview URL (if verified), test evidence, owner/agent, blocker, next action, last update.

## 2. NON-NEGOTIABLE PRODUCT DECISIONS

### 2.1 Product vision and canonical architecture
- Stuwy/Tutorly is a French-curriculum-aligned, age-adaptive learning product from CP through Terminale.
- Five student destinations: **Home / Learn / Tutor / Practice / Me**. Subjects are inside Learn and Practice, not separate bottom navigation tabs.
- One shared learning model for mastery, misconceptions, prerequisite gaps, attempts, recommendations, and review. Tutor, Learn, and Practice share evidence and preserve session context across handoffs.
- Prefer deterministic exact grading, transformations, and animations where feasible; AI interprets submissions and generates contextual explanations but must not certify mastery on its own.
- Reuse existing Tutor chat, TwoCards, KidExplanationFlow, lesson player, curriculum, analytics, parent portal, and manipulatives before building parallel systems.
- Adapt explanations to the student's school grade, actual understanding, and age. Do not assume a rigid permanent learning style.
- Learning priority: accuracy, understanding, independence, retention; avoid decorative complexity and excessive speed pressure.

### 2.2 UX and educational quality
- Mobile-first, Android-safe areas, accessible controls, keyboard and reduced-motion support, compact use of screen space.
- Avoid large side margins, multiple nested cards, redundant text, excessively tall feedback panels, and content hidden behind bottom navigation/composer.
- Every exercise must state a **clear action** the student should take, in grade-appropriate French, before asking for input.
- Interactive learning should use selection, dragging, graph manipulation, fraction bars, number lines, balance/equation transformations, not just multiple-choice text.
- Show a **short on-screen explanation of what an animation is doing**. "Pourquoi cette étape ?" expands deeper reasoning; students should not have to open it to understand the basic action.
- Correct/incorrect feedback must be explicit; never display "Réponse non évaluée" for an evaluable answer.
- Explain mistakes with actionable hints; use progressive assistance, retries, mini-challenges, and return-to-task navigation.
- All demonstrations must distinguish mock/simulated content from actual persisted student results.

### 2.3 User approval and release boundaries
- No production app changes, protected-branch merges, Supabase migrations/data writes, paid AI calls, or public deployments without the applicable approval.
- Do not merge the Universal Tutor branch into the Explanation V2 integration workstream unless the user explicitly approves it.
- Verify before creating a preview URL; a path yielding 404 is NOT a delivered demo.
- Vercel rate/quota restrictions can block preview publication; verify current quota and retry rather than promise a reset time.
- Code completion is separate from browser acceptance, Vercel preview publication, and release.

## 3. WORKSTREAM AND BRANCH REGISTER

| Workstream | Known branch / worktree | Status | Guardrail |
|---|---|---|---|
| V1 stabilization | release/v1-stabilization; /Users/hiroshigawa/projects/stuwy-v1 | Active/historical; exact head VERIFY | Do not overwrite with V2 experiments |
| Practice and guided lessons | feature/guided-practice-lessons; historical practice/learning | Existing work; current merge state VERIFY | Reuse, do not duplicate |
| Stuwy Explanation V2 | feature/stuwy-explain-v2 | Prototype work reported; head VERIFY | Keep separate from Universal Tutor |
| Explanation V2 interactive mathematics | feature/explanation-v2-interactive-math | Relevant branch exists; actual content/merge state VERIFY | Inspect before editing |
| Explanation V2 integration | integration/stuwy-explain-v2 | Branch exists; exact integration state VERIFY | No blind merges |
| Historical explanation branch | explain | Branch exists; content VERIFY | Check for Universal Tutor content before choosing |
| Universal Tutor V2 | feature/v2-universal-tutor | Design/implementation stream, EXCLUDED from Explanation V2 consolidation by user request | No merge without approval |
| Parent experience | historical parent branch | Existing parent portal; integration state VERIFY | Preserve family RLS and child switching |
| Shared project ledger | docs/stuwy-project-ledger | Dedicated documentation-only branch | Update this file here; do not merge automatically |

**Branch safety protocol:** fetch refs; inspect git status and heads; compare merge bases and diffs; classify features and conflicts; propose selective cherry-picks/merges with explicit source/target; run regression checks; only then implement approved integration. Do not infer that similarly named branches have identical code.

## 4. MASTER PRODUCT BACKLOG — AGREED DIRECTION

| ID | Initiative | Current state | Acceptance / next step |
|---|---|---|---|
| P-01 | V2 UX/UI blueprint, mobile/desktop, 4 age bands, 5-tab navigation, parent portal | APPROVED / prototype work reported; current acceptance VERIFY | Clickable preview covering essential flows, age adaptation, errors, loading, empty states |
| P-02 | Tutor question/photo/document ingestion with rich interactive learning blocks | APPROVED / existing Tutor foundation | Demonstrate Tutor -> animation/lesson/practice -> resume original question |
| P-03 | Photomath-style mathematics: exact step-by-step symbolic transformations with animated visual demonstration | APPROVED / interactive prototype work reported | Show operation, result, concise explanation and expandable why; test math correctness |
| P-04 | Video integration in explanations and lessons | APPROVED / integration design pending | Reusable video block, curated content, captions, controls, progress/resume, fallback, age suitability |
| P-05 | Brilliant-like interactive manipulation, not copied assets/code | APPROVED / exploratory prototypes reported | Reusable fraction, number-line, graph, equation and tile interactions |
| P-06 | Student-clickable fraction models (e.g. select 3 of 4 equal parts) | DEMO REVIEWED | Test selection, hints, validation, mobile touch, accessibility |
| P-07 | Grade-appropriate lesson questions and instructions | APPROVED / corrections requested | Review all demo levels, especially math language and action clarity |
| P-08 | Reusable animations and module intelligence catalog | APPROVED / existence of complete catalog VERIFY | Inventory actual components, location, props, constraints, Learn/Tutor/Practice reuse, tests |
| P-09 | Compact feedback and explanation layout | APPROVED / visual issues observed | No excessive horizontal margins, nested panels, or hidden continuation buttons |
| P-10 | Calendar, study plan, reminders and alerts | APPROVED AS PRODUCT DIRECTION; not verified implemented | Unified calendar of schoolwork, review, tests and student-chosen study blocks |
| P-11 | Teacher-defined upcoming tests and practice coverage | APPROVED AS PRODUCT DIRECTION; not verified implemented | Support teacher-assigned syllabus and test dates, not only AI-inferred topics |
| P-12 | Test-date discovery | PLANNED | Student/parent/teacher entry; optional document/photo parsing with confirmation; never invent dates |
| P-13 | Adaptive test preparation | PLANNED | Backward plan from exam date, syllabus mapping, diagnostic checks, revision and reminders |
| P-14 | Personalized next-best-action, prerequisite remediation, spaced review | Canonical architecture; historical phases reported accepted | Verify current target implementation and cross-area evidence |
| P-15 | Parent progress, family switching, language/account settings | Existing parent foundation + planned enhancement | Parent-child isolation, understandable reports, child switch, logout, language |
| P-16 | Structured curriculum lessons with teacher review, titles, levels, subject/grade filters | Draft work reported in guided-practice stream | Verify published vs draft, no accidental overwrite, full CM2 coverage |
| P-17 | App-wide production hardening and launch readiness | PLANNED / ongoing | CI, security, RLS, devices, analytics, deployment, rollback |

### Calendar and test preparation — intended differentiator
Do not reduce the calendar to a passive schedule. Proposed experience:
- **What is coming?** Test/homework dates entered by student, parent or teacher, or extracted from an uploaded note/photo after explicit confirmation.
- **What will be tested?** Teacher-defined chapters, objectives, sample exercises and marking expectations take precedence over generic guesses; link them to the French curriculum.
- **What should I study today?** Short personalized sessions chosen from time available, readiness, prerequisite gaps, and spacing.
- **What if I fall behind?** Re-plan without punitive notifications, and explain trade-offs.
- **Am I ready?** Evidence-based readiness by test objective, practice questions and error history, with uncertainty shown.
- **Parents/teachers:** Appropriate visibility and permissions; do not expose other children's records or allow untrusted data to overwrite grades.

These are product intentions, **not claims of working calendar features**.

## 5. EXPLANATION V2 / INTERACTIVE MATHEMATICS — DEMO OBSERVATIONS

The following states were seen or discussed in screenshots in project conversations. **Their exact code locations, latest commits and preview URLs still require verification.**

| Demo | Evidence from review | Product decision / outstanding QA |
|---|---|---|
| CM2 fraction addition 3/4 + 1/2 | Bar model and numerical prompt displayed; initial question unclear | Explain each visual part and explicitly ask what to select/count; validate 5/4 accurately |
| CM2 build 3/4 | Four tappable fraction-bar segments shown | Allow choosing three of four, count live, verify, reset, hints, tactile feedback |
| 4e affine function / graph manipulation | Graph with draggable control points and target y=2x+1; user found instructions confusing | First teach axes, slope and intercept; stage one action at a time; correct curriculum-level labeling |
| 5e equation 3x+5=20 | Three modes shown: Comprendre / Résoudre ensemble / M'entraîner seul | Reduce screen crowding; keep one clear focus at a time |
| Equation animation subtract 5 on both sides | Animated terms/cancellation, compact explanation and "Pourquoi cette étape ?" | Keep short always-visible action description; expanded why optional; avoid ambiguous crossed-out terms |
| TwoCards fraction enclosure 7/3 | Incorrect/ungraded feedback reported in V1 | End-to-end exact validator and displayed result need real-component acceptance |
| Mobile explanation cards | Excessive side margins, stacked nested panels, bottom composer/navigation overlap | Remove unnecessary wrappers and ensure completion/continue reachable on small screens |
| Demo publication | A shared route returned 404; later local lab screenshots available | Verify URL and branch deployment before sharing; Vercel preview pending if quota blocked |

### Math animation design contract
1. State the problem and objective in one short sentence.
2. Show one transformation at a time, with visible before/after or animated transition.
3. Put the operation label on screen (e.g. "On soustrait 5 des deux côtés") BEFORE or during motion.
4. Explain the immediate mathematical consequence in one line.
5. Offer "Pourquoi ?" for deeper conceptual reasoning, not as the only explanation.
6. Allow replay, previous/next, pause, reduced motion and non-animation equivalent.
7. Include an active student check or manipulation where pedagogically useful.
8. Use exact arithmetic/symbolic validation; never animate a false equality.
9. End with explicit answer, verification, understanding check and handoff to targeted practice.
10. Adapt vocabulary and visual density to grade; no childlike UI for high school.

### Reusable module catalog (to be reconciled with code)
Proposed entries: FractionModel/FractionBar, NumberLine, ObjectCounter, ArrayBuilder, PlaceValueBlocks, BalanceScale, GeometryCanvas, draggable CartesianGraph, AlgebraTiles, EquationStepAnimator, MathStepExplanation, VideoLessonBlock, MultipleChoiceChallenge, interactive feedback, HintStack, Tutor-to-Practice handoff.

For EACH actual module, record:
- exact file path, export name, source branch, commit SHA;
- status (prototype / production), age/subject, required props/data contract;
- interactions and animation semantics;
- supported contexts: Learn / Tutor / Practice;
- accessibility and reduced-motion behavior;
- test fixtures and example route;
- known defects and limitations.

Do not label a proposed module "implemented" until located in the repository and tested. The user specifically requested an **intelligence/knowledge-base file** for all animations and modules; create or reconcile docs/STUWY_INTERACTIVE_MODULE_CATALOG.md after repository inspection.

## 6. EXISTING CANONICAL ARCHITECTURE / HISTORICAL PHASES

The canonical architecture file describes a 17-phase roadmap: audit; age configuration; learning types; LearningSessionPlayer; mastery; shared learning events; prerequisites; Tutor integration; Home; Skills Lab; math practice; manipulatives; cross-subject activities; spaced review; structured AI generation; personalization; parent progress; production hardening.

**Historical handover dated 2026-11-01** reports phases 0–15 largely accepted or verified in a historical "learning" stream, with Phase 15.1 Tutor hero/mobile acceptance outstanding, Phase 16 parent progress and Phase 17 hardening not yet accepted. That handover is NOT a statement about the latest Explanation V2 branch or release.

Known existing foundations to inspect/reuse:
- Tutor ChatInterface, MessageInput, AttachmentMenu, CameraCapture, ImageCropDialog, useChat.
- KidExplanationFlow, TwoCards, CompactMathStepper, lesson/practice components, LessonV2Player.
- Curriculum topics/objectives/prerequisites, student mastery, learning events, age config, XP/streak.
- Guardian/parent portal with family authorization and child switching.
- Supabase staging referenced in prior work; confirm exact project/environment before changes.

## 7. OPEN ISSUES / BLOCKERS

| ID | Severity | Issue | Required evidence to close |
|---|---|---|---|
| B-01 | Closed for this preview | The specified /demo.html route opened and ran in the interactive browser at the audited head | Recheck if the deployment or alias changes |
| B-02 | High | Vercel preview may be limited by deployment quota | Query deployment status/limit; retry when allowed; do not invent reset time |
| B-03 | High | Mobile explanation bottom action can be obscured by composer/nav | 320/375/390/447px and desktop screenshots + clickable continuation |
| B-04 | High | Excessive margins/nested feedback cards | Side-by-side before/after mobile QA; maintain readability |
| B-05 | High | V1 TwoCards "Réponse non évaluée" for 7/3 enclosure | Full input -> classifier -> TwoCards -> grading integration test and UI confirmation |
| B-06 | Medium | Affine-function activity now labelled 3e and uses French notation; exact grade fit and wording still need teacher review | Teacher review and user test |
| B-07 | Medium | Animation operation not self-explanatory without opening "why" | Short inline action sentence visible during each transition |
| B-08 | High | Branch consolidation risk, especially Universal Tutor exclusion | Exact merge/diff report before any integration |
| B-09 | Medium | Current interactive module inventory not verified | Repo file-path/props audit and catalog |
| B-10 | Medium | Current production vs staging vs local demo divergence | Environment/branch/commit matrix |
| B-11 | Medium | Video sourcing, licensing, and player architecture not finalized | Video content policy, permissions, captions and fallback |
| B-12 | Medium | Calendar/teacher-defined test requirements not specified as data contracts | PRD, role permissions, calendar events and acceptance tests |

## 8. NEXT ACTIONS — ORDER OF EXECUTION

**A. Documentation and reality check (repository/CI/deployment metadata reconciled 2026-11-26; interactive preview outstanding).** Inspect GitHub Explanation V2 and integration branches, identify latest commits, exact routes, previews, existing module catalog and tests. Populate a current-state evidence table in this ledger. Do not edit application code during the audit.

**B. Restore a single working review surface.** Verify or publish an authorized non-production Vercel preview for Explanation V2; provide ONE working URL with a clear demo menu and a version/commit label. If Vercel is blocked, use a local/Work preview and report the limitation.

**C. Polish existing math animations BEFORE redesigning lesson structure.** Make animation instructions explicit, fix grade clarity, compact UI, mobile actions and the graph experience; test fraction selection, fraction addition and equation steps.

**D. Build the animation/module intelligence catalog.** Inventory real components, code paths, interactions and reuse eligibility across Tutor, Learn and Practice.

**E. Validate math pedagogy.** Teacher-style rubric: correct mathematical steps, age vocabulary, visual representation, meaningful interaction, error recovery, accessibility and completion. Compare patterns observed from Brilliant and Photomath without copying proprietary code/assets.

**F. Then design lesson structure and integration.** Align with canonical LearningSessionPlayer, teacher-reviewed draft/publish process, video block, Tutor handoffs and learning evidence.

**G. Plan calendar and exam-prep V2.** Write PRD and UX flows including teacher-defined test content, confirmed dates, reminders and readiness, then obtain approval before implementation.

**H. Separate production launch and branch consolidation.** Keep V1 fixes isolated; propose merge plan with excluded Universal Tutor branch; regression-test before deployment.

**Current execution state as of 2026-11-28:** F.03 isolated PASS; F.04A integration candidate PASS at runtime bb112213, documentation head 984c920, on integration/stuwy-interactive-lessons. F.04B external draft import proposed next. Teacher approval, objective binding, signed-in live staging verification and persistent evidence pending. F.05–H pending; PR #56 open/draft targeting parent. No production integration claimed.

## 9. REQUIRED WORK LOG FORMAT — APPEND AFTER EACH TASK

### YYYY-MM-DD HH:MM — [Task ID] Short title
- **Workstream / branch / SHA:**
- **Status before -> after:**
- **Decision / user approval:**
- **Files changed:**
- **What was implemented vs only planned:**
- **Tests:** commands, pass/fail, scope
- **Visual QA:** actual tested URL/device/viewport; screenshot path if applicable
- **Deployment:** staging/production/none; exact environment
- **Open issues / blockers:**
- **Next action:**

**Update rules:** Preserve history; do not silently replace old claims. Mark contradictions and reconcile with commit evidence. Add dates and source of every status change. If a test is not run, write NOT RUN, not PASS. For any failed deployment, mark NOT DEPLOYED. Update both the relevant backlog row and this log.

### 2026-11-26 — LEDGER-001 Create cross-chat living ledger
- **Workstream:** documentation only.
- **Branch:** docs/stuwy-project-ledger.
- **Status:** initial consolidated planning and review history recorded.
- **Basis:** project conversation, user-provided canonical architecture and prior handover material; current repository implementation details NOT yet audited.
- **Application code / database / production:** no changes intended.
- **Next action:** verify latest GitHub branch heads, demo route, Vercel state and module inventory; update status with concrete evidence.


### 2026-11-26 — LEDGER-002 GitHub branch and interactive-module audit checkpoint
- **Workstream / branch:** documentation-only audit of `feature/stuwy-explain-v2`, `feature/explanation-v2-interactive-math`, `integration/stuwy-explain-v2`, `feature/guided-practice-lessons`; recorded on `docs/stuwy-project-ledger`.
- **Status before -> after:** NEXT / UNKNOWN -> IN PROGRESS (repository structure and PR evidence checked; no browser acceptance).
- **Decision / user approval:** Follow Memory.txt's instruction to continue from ledger, audit first, preserve branch and release safeguards.
- **GitHub evidence as checked 2026-11-26:** default `main` comparison base `5b5ea1de14c223b28f1838b105b6d82d0385cdf3`. GitHub compare reports feature/stuwy-explain-v2 diverged (60 ahead, 1 behind); feature/explanation-v2-interactive-math diverged (158 ahead, 408 behind); integration/stuwy-explain-v2 diverged (16 ahead, 1 behind); feature/guided-practice-lessons diverged (82 ahead, 5 behind). These figures are per comparison against current main, NOT a recommendation to merge. `feature/v2-universal-tutor` was behind main (0 ahead, 44 behind); leave excluded. `release/v1-stabilization` was behind main (0 ahead, 5 behind).
- **PR evidence:** [#56](https://github.com/UltraSaura/tutorly-navi/pull/56) WIP Explanation V2 interactive math open; [#54](https://github.com/UltraSaura/tutorly-navi/pull/54) development baseline/browser QA open; [#55](https://github.com/UltraSaura/tutorly-navi/pull/55) mental calculation quiz open. Open PR does not prove release.
- **Module catalog discovery:** `docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md` already exists on `feature/explanation-v2-interactive-math`; it describes the new Explanation V2 activity kinds, `MathDemonstration`, equation solver/animation modules, reusable contracts, linked GitHub CI runs, and a standalone demo at `/demo.html`. It explicitly disclaims a complete inventory of old Tutorly modules. **Reconcile/extend that file; do not replace it with an unrelated catalog.**
- **Routes found in source:** `src/App.tsx` in interactive-math branch registers `/dev/explanation-v2-math` only on dev/approved preview hosts. The catalog describes a preview at https://stuwy-git-feature-explanation-v2-interactive-math-stuwy.vercel.app/demo.html ; this URL was documented in source but **NOT opened/validated in an interactive browser during this checkpoint**. Do not advertise it as verified working.
- **Code/tests:** file and comparison inspection only. Tests NOT RUN in this checkpoint. The catalog cites historical CI PASS runs, including #45722482002 and #45718920651; independently reconcile current head SHA to each CI run before treating these as current.
- **Visual QA:** NOT RUN; screenshot/device acceptance remains outstanding.
- **Files changed:** this ledger only; no app code, Supabase, Vercel deployment, protected branches or production modification.
- **Blockers:** full branch-head/PR SHA reconciliation, actual Vercel state and browser route check, current CI and exhaustive module mapping.
- **Next action:** complete A with exact branch head SHAs, PR/CI and Vercel-to-commit matrix; then B verify one browser-working non-production review surface before UX redesign or code modification.


### 2026-11-26 — LEDGER-003 Branch heads, CI and Vercel reconciliation
- **Status:** Task A repository/CI/deployment metadata checkpoint complete; interactive preview validation remains outstanding, Task B blocked on current preview and browser access. No code or release acceptance implied.
- **Exact branch heads:** main `5b5ea1de14c223b28f1838b105b6d82d0385cdf3`; feature/stuwy-explain-v2 `cec2b07a802844aacd789bd01e58d8316f73a1c4`; feature/explanation-v2-interactive-math `a92d3c797c3ce38361ea6e10d925e9e9ace2c97d`; integration/stuwy-explain-v2 `828413a32af273cb1f2dbc27711f7c86f0574a23`; feature/guided-practice-lessons `a57846c388c904fff15bc374a13afa06f0d9f6db`; release/v1-stabilization `d53af6c49d63fa8bffb9a939e3c5968267c21add`; feature/v2-universal-tutor `03698572729b756d9a90231ba45a4ca7ed574956` (excluded).
- **PR #56:** open draft, head matches interactive-math branch, base parent `55f30eccc725a832463373dc85f0ce78cb0b229f`. IM-D02.4 adds guided operation -> cancellation -> simplified result -> advance, always-visible instructions, targeted remediation, mode state preservation. PR reports 93/93 browser and 18/18 real-player checks in run #45725652079; job status independently confirmed successful. Latest head-associated run [#45725868750](https://github.com/UltraSaura/tutorly-navi/actions/runs/45725868750) independently confirmed success, both browser and unit-and-build jobs, including desktop/mobile interactions, standalone demo smoke, exact math/parser, TypeScript, focused lint and production build. No tests newly executed in this chat; counts are PR-reported, not independently counted from logs.
- **Vercel:** branch alias resolves to READY deployment `dpl_92ojhCdfh5gvwiWX7UM7QRtJYjeP`, source `ac0c7c37ea740e8ab6a992dca0c7fbf98ccadc45`, target null (preview), older than current head. List of recent branch deployments confirms this is latest returned record. PR reports daily Hobby API deployment limit 402 for IM-D02.4; no redeployment attempted or reset time inferred in this chat. B-01/B-02 remain open. Preview candidate https://stuwy-git-feature-explanation-v2-interactive-math-stuwy.vercel.app/demo.html ; Vercel metadata verified but route interaction NOT RUN. Existing browser tab inspection failed because extension lacks host permission; no interactive browser controls available in Chat mode.
- **Files changed:** ledger only. No app code, branch merge, Supabase or Vercel writes.
- **Next:** Task B: establish current non-production preview at head or verified equivalent runtime commit; use authorized Work/Codex browser to test /demo.html at 375/447/1280px, capture evidence and version label. If deployment limit persists, use isolated local preview of exact head. Keep user acceptance separate from CI. Full cross-app module inventory remains Task D.


### 2026-11-26 — LEDGER-004 Task B preview deployment
- **Status:** Task B IN PROGRESS; authorized isolated preview request accepted by Vercel, latest observed state BUILDING.
- **Branch / SHA:** feature/explanation-v2-interactive-math / a92d3c797c3ce38361ea6e10d925e9e9ace2c97d.
- **Deployment:** dpl_2df5cLdJssKvScv8dH1W5gMbSDJ6, https://stuwy-6dy8t334d-stuwy.vercel.app/demo.html (candidate; browser NOT RUN). Target null (non-production preview). Previous quota restriction did not prevent this request. Do not claim READY until confirmed; do not claim interactive acceptance without browser QA.
- **Decision:** deploy exact CI-verified branch head without forced rebuild, project-settings change or production promotion; no application source, database or branch merge changes.
- **Next:** inspect deployment and verify branch alias/source SHA; interactively test /demo.html at 375/447/1280px, record actual screenshots and outcomes. If browser access unavailable, hand off to Work/Codex.


### 2026-11-26 — LEDGER-005 Latest preview READY and route verified
- **Status:** Task B deployment and HTTP route verification PASS; interactive live browser acceptance NOT RUN, remains open.
- **Branch / SHA:** feature/explanation-v2-interactive-math / a92d3c797c3ce38361ea6e10d925e9e9ace2c97d, exact match with audited GitHub head.
- **Deployment:** dpl_2df5cLdJssKvScv8dH1W5gMbSDJ6 READY, target null, no alias error. Exact preview https://stuwy-6dy8t334d-stuwy.vercel.app/demo.html . Authenticated Vercel fetch returned HTTP 200, expected French demo HTML, React root, built demo JS and CSS asset references, noindex. Fetch uses Vercel temporary share-link mechanism; no share token recorded or distributed. This verifies HTTP delivery, not JS runtime or pedagogical acceptance.
- **Tests:** existing head CI PASS as recorded in LEDGER-003; no new interactive browser tests or screenshots. Chat browser only reads open tabs and prior host permission failure remains; use Work/Codex for live visual acceptance.
- **Files changed:** ledger only. No app code, database, production promotion, or branch merges.
- **Next:** targeted live preview validation of guided equation operation/cancellation, mode switching, fraction selection/addition, graph manipulation, hints and completion at 375/447/1280px, then Task C based on observed defects.

## 10. CONTINUOUS UPDATE OPERATING PROCEDURE

### In every ChatGPT Work / Codex session
1. At session start, read this ledger and check live code state.
2. Before implementation, log proposed task ID, scope, branch, acceptance and exclusions.
3. During work, capture exact commits, tests and screenshots/URLs. For lengthy tasks, checkpoint after each independently verifiable milestone.
4. At completion, update backlog, blockers, next actions, and append a dated log.
5. Commit only the ledger file to docs/stuwy-project-ledger (or prepare a documentation-only PR if GitHub write permission is absent).
6. Send the user the permanent ledger URL, working demo URL if any, and a short status summary.

**Important limitation:** ChatGPT cannot silently edit GitHub after a chat ends or guarantee updates from other independent Codex/Work sessions. Each agent must be explicitly instructed to update this ledger, or a separately authorized scheduled automation must be configured. Never claim that an update happened unless GitHub confirms the commit.

### Standard update instruction to paste into any implementation agent
"Before starting, read the latest docs/STUWY_PROJECT_LEDGER.md from branch docs/stuwy-project-ledger in UltraSaura/tutorly-navi. Work only on the explicitly approved target branch. Before stopping, update that ledger with the exact feature status, code SHA, tests, preview URL, decisions, blockers and next task; preserve prior entries and commit the documentation-only update to docs/stuwy-project-ledger. Do not touch production, Supabase, or the excluded Universal Tutor branch without approval. If the ledger update fails, report it and supply the complete proposed update."

## 11. SOURCE MATERIAL AND CONFLICT RESOLUTION

1. **Canonical architecture:** user-supplied "Tutorly — Final Product & Adaptive Learning Architecture" (canonical product and implementation roadmap). This ledger tracks execution; it does not replace architecture.
2. **Current GitHub source and commits:** authoritative for what code exists, not for user acceptance.
3. **Current working preview and user visual review:** authoritative for observable UX, not for backend persistence.
4. **V1 stabilization reports and screenshots:** authoritative for the issues observed in that environment, not necessarily V2.
5. **Product conversation decisions:** authoritative for approved goals and constraints; status must be rechecked against code.
6. **Unverified historic assistant statements:** background only until corroborated.

If two sources disagree: record both, identify dates/branches, preserve functioning production behavior, request approval for a product-direction change, and do not silently merge conflicting architectures.


### 2026-11-26 — LEDGER-006 Task B.3 interactive preview acceptance
- **Workstream / branch / SHA:** Explanation V2 interactive mathematics / `feature/explanation-v2-interactive-math` / `a92d3c797c3ce38361ea6e10d925e9e9ace2c97d`.
- **Status before -> after:** preview HTTP-ready, interactive acceptance NOT RUN -> functional browser review PASS for the activities below; exact requested viewport acceptance PARTIAL / NOT RUN.
- **Preview:** https://stuwy-6dy8t334d-stuwy.vercel.app/demo.html opened and rendered. UI identifies this as a simulated local lab with no Supabase access and no saved grades.
- **Functional checks:** PASS — CM2 fraction selection (3/4), fraction addition (3/4 + 1/2 = 5/4), coordinate placement to (2 ; 3) using arrow controls, algebra tiles for 2x + 3, linear-function construction y = 2x + 1 using controls and mode switching, simple equation 3x + 5 = 20 with wrong/correct answer and hint, complete two-sided equation walkthrough through 16 = 16, fractional solution walkthrough and independent grading of -5/2 with wrong answer and all three progressive hints, line fit adjusted to slope 1.7/intercept 1.4 with displayed squared error 0.3 and success feedback, and complete CM2 path through its 5/5 conclusion. Exact arithmetic checked against the displayed transformations and expected results.
- **Incorrect-answer / hint coverage limits:** wrong answers and progressive hints were exercised in fraction addition, coordinate placement, tile construction, linear-function practice, simple equations, fractional-solution practice, and line fitting. Wrong-selection feedback/hints for standalone fraction selection and wrong-answer/hint behavior in standalone two-sided-equation practice were NOT RUN. The CM2 path used correct fraction selection and included an incorrect first answer in fraction addition.\n- **Animation check:** PASS for the equation demonstrations inspected. The operation and immediate consequence remain visible without opening “Pourquoi cette étape ?” (subtract 5, subtract 2x, subtract 3, divide by -2, substitute/check). Fraction-addition walkthrough also exposes the visual goal and explanation. Animation motion itself was reviewed through the live UI; no timing/accessibility or reduced-motion audit was performed.
- **Defect — Medium:** switching from completed “M’entraîner seul” to “Résoudre ensemble” leaves the independent-mode “Bravo ! x = 5” completion message, “Activité terminée” and “Réussi sans aide” status visible while the guided mode is at step 1/3 asking what operation to perform. This gives contradictory progress and feedback. **Correction:** scope completion/feedback to the active mode or reset it when switching modes; preserve only compatible progress. Screenshot captured in the browser review thread.
- **Potential curriculum issue — Medium / verify:** the affine-function activity is labelled 4e while explicitly teaching slope m and intercept b, then asks students to build y = 2x + 1. Confirm intended grade and French curriculum vocabulary/notation with a teacher before release; stage or relabel the activity to match the intended level.
- **Minor copy issue:** tile success text renders “2 tuile(s) x”; use correct French agreement (“2 tuiles x”).
- **Viewport / visual QA:** a responsive screenshot was captured at the available browser size (approximately 1365 × 1024). The requested exact 375px, 447px and 1280px widths were **NOT RUN**: the available browser controls did not expose viewport resizing. Mobile layout, drag-only graph/point interactions, touch target sizing, keyboard navigation, reduced-motion behavior, and small-screen continuation visibility remain unverified. Screenshots of the line-fit prompt and equation mode mismatch were captured inline in the browser review thread; no local screenshot artifacts were persisted.
- **PASS/FAIL/NOT RUN summary:** all 9 standalone activities and the full CM2 learning path were functionally exercised; core math and visible feedback PASS. Equation mode-switch progress consistency FAIL. Exact viewport acceptance NOT RUN. Production/LessonV2Player persistence NOT RUN because this route is explicitly a simulated local lab.
- **Files changed:** this ledger only. No application code, merge, Supabase, or production/deployment change was made.
- **Next action:** fix the equation mode-switch state leak and confirm the affine-function grade/notation; then rerun acceptance at 375px, 447px and 1280px, including actual drag/touch behavior and scroll-to-completion. Keep production acceptance separate from this demo.


### 2026-11-26 — LEDGER-007 STUWY C.01–C.05 interactive mathematics stabilization
- **Workstream / branch:** STUWY C.01–C.05 on `feature/explanation-v2-interactive-math`; starting code SHA `a92d3c797c3ce38361ea6e10d925e9e9ace2c97d`. Final code tree pushed via connected GitHub integration: `fdc27319c08d42294d7570bb11aa9fb2e238b082` (corrective follow-up to `74a1d9cfa8c23b13a7fa8ac69d51355470786975`; full 335,892-byte package lock verified against the tested local blob). PR [#56](https://github.com/UltraSaura/tutorly-navi/pull/56) verified **open and draft**.
- **Status before → after:** B.3 PARTIAL PASS → **TASK C PARTIAL PASS — REMAINING DEFECTS**. Work is committed; browser acceptance and project-wide lint are incomplete.
- **C.01 equation mode state:** Demonstrated, guided, and solo feedback/completion are now mode-scoped. Guided solving remains available after solo validation; solo assessment evidence and assisted evidence are retained separately; the player records one completion per activity block. Regression coverage was added to the Playwright activity and player fixtures for mode transitions, completion preservation, progression gating, and duplicate completion callback counting.
- **C.02 curriculum/notation:** The affine-function demo now displays level 3e and uses “fonction affine”, “coefficient directeur a”, “ordonnée à l’origine b”, and (f(x)=ax+b) in the demo, graph labels, questions, hints, feedback, and tests. The official Édubase fiche identifies a Troisième affine-functions pathway; the exact age fit and terminology still require teacher review. [Official Édubase reference](https://edubase.eduscol.education.fr/fiche/22940).
- **C.03 grammar:** Algebra-tile success feedback and hints now use singular/plural forms (“1 tuile x”, “2 tuiles x”, “1 unité”, “3 unités”).
- **C.04 responsive/accessibility:** The Playwright suites now target 320, 375, 390, 447 and 1280 CSS pixels and include overflow, 44px button target, keyboard, touch, pointer drag, reduced-motion, feedback, continuation, all nine standalone activities, the complete CM2 path and actual LessonV2Player fixtures. **Browser suites NOT RUN; screenshots NOT CAPTURED.** Playwright Chromium download from the official browser CDN returned HTTP 403 in this environment. The system Chromium launcher also cannot start because `/usr/lib/chromium/chromium` is absent. Thus the 5 viewport layouts, pointer/touch behavior, screenshots and fixture flows remain unverified.
- **C.05 answer coverage:** Added browser cases for fraction-selection wrong answer/hints/retry/success and two-sided-equation independent wrong answer, hint, retry and success. The LessonV2Player fixture covers continuation gating and mode preservation. These browser cases are authored but **NOT RUN** due to the Chromium blocker.
- **Tests / validation:** Full Vitest `npm test -- --run`: **464/464 PASS (63 files)**. Focused explanation-v2 tests: **46/46 PASS (8 files)**. `npx tsc --noEmit`: PASS. `npm run build`: PASS. Focused ESLint on changed feature/test/QA files: **0 errors, 3 Fast Refresh warnings** (the existing `LessonV2Player.tsx:51` `any` was overridden for the focused lint command). Full `npm run lint`: **FAIL**, reporting 946 errors and 86 warnings across the repository; unrelated pre-existing errors remain unaddressed. Playwright: **NOT RUN**; no browser test count or screenshots are claimed.
- **Catalog:** `docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md` updated for 3e terminology and the outstanding teacher review.
- **Scope / deployment:** No merge, production deployment, Supabase change, TwoCards/CompactMathStepper change, or Task D work.
- **Next action:** Run the authored Playwright suites using an available Chromium browser at the five required widths; inspect/save screenshots, fix any defects, verify actual player callbacks/evidence, and rerun focused browser QA. Teacher review remains required for exact 3e fit and wording.


### 2026-11-26 — LEDGER-008 Task C hosted CI reconciliation
- **Status:** TASK C PARTIAL PASS; exact PR #56 head fdc27319c08d42294d7570bb11aa9fb2e238b082 confirmed open/draft. Hosted CI supersedes local Chromium NOT RUN for the standalone suite only.
- **Evidence:** [run #45882304386](https://github.com/UltraSaura/tutorly-navi/actions/runs/45882304386): unit-and-build PASS; browser FAIL after successful runner installation. 180 standalone checks, 150 PASS/30 FAIL across 320/375/390/447/1280px. Mode-switch regression passes. Production-preview smoke skipped; real-player suite not established as executed. [QA artifact](https://github.com/UltraSaura/tutorly-navi/actions/runs/45882304386/artifacts/15147578083) uploaded 56 files; screenshots not independently inspected in this chat.
- **Confirmed root causes from source:** EquationDecompositionActivity.tsx line 114 calls undefined updateModes on invalid rational input, causing missing denominator feedback and runtime errors. LinearFunctionActivity.tsx line 96 skip-demonstration button lacks min-height; CI measures 20–40px, below 44px. Other affine timeouts may cascade from failed setup; isolate each test before classifying app defects.
- **Next C.06:** repair undefined updater using existing solo-mode state API; enforce 44px skip control; make affine QA cases independently enter appropriate mode; verify all five widths and actual player fixture using hosted CI, collect artifacts, verify no runtime errors and no duplicate completion. Baseline full lint against starting SHA without broad unrelated refactor; teacher review pending. No Task D until technical gate resolved or explicit approval.
- **Scope:** documentation only in this session; no code changes, merges, Supabase or deployment.


### 2026-11-26 — LEDGER-009 Task C.06 hosted acceptance

- **Result:** TASK C COMPLETE — READY FOR ACCEPTANCE. Implementation commit `ab12e74da3831c29628db3f0c54f9eb948e0461c` is the parent of final branch head `3fc22b11a3d595da53fe9b787daec475d3f233c4` (catalog-only documentation update). Final head CI is green. PR [#56](https://github.com/UltraSaura/tutorly-navi/pull/56) remains open and draft.
- **Hosted validation:** [GitHub Actions run #45887495298](https://github.com/UltraSaura/tutorly-navi/actions/runs/45887495298), on final branch head `3fc22b11a3d595da53fe9b787daec475d3f233c4` — unit/build and browser jobs PASS. Standalone browser suite: **180/180 PASS** at 320, 375, 390, 447 and 1280px. Real LessonV2Player: **40/40 PASS**. Five-step CM2 production-preview smoke PASS. No JavaScript runtime errors. [Screenshot and QA report artifact](https://github.com/UltraSaura/tutorly-navi/actions/runs/45887495298/artifacts/15149678492) includes screenshots and JSON reports.
- **C.06.1 equation runtime:** Removed the undefined updater call; invalid answers use the existing solo-mode state updater and distinguish zero denominator from empty/malformed input. Hosted cases cover empty, malformed, zero denominator, wrong integer, wrong fraction, equivalent correct fractions, hints/retries and success.
- **C.06.2 affine touch target:** Skip-demonstration control now has minimum 44px height. The previously measured 20–40px target is corrected.
- **C.06.3 regression review:** The first failures were test setup: a demonstration title regex did not match the current “constante” label, dependent scenarios inherited demonstration mode, and the slope scenario reset b to zero while asserting b=1. The 320/375/390 pointer cases targeted a graph below the viewport; scrolling it into view fixed the tests, and all five pointer viewport checks passed. Player checks were updated to respect the actual prerequisite gate. These were QA expectation/setup defects; no remaining affine interaction defect was observed.
- **C.06.4 browser/player acceptance:** All five required viewports pass with no unintended horizontal overflow. Checks include keyboard, touch, pointer drag, reduced motion, feedback, continuation/progression gates, equation mode switching, state retention and complete CM2 path. Duplicate completion is guarded in the player by a per-block completion set and the standalone mode regression confirms one completion attribution.
- **C.06.5 lint:** Focused lint passes. Full-repository lint was compared at starting commit `a92d3c797c3ce38361ea6e10d925e9e9ace2c97d` and current implementation tree: **946 errors / 86 warnings on both**, with no newly introduced lint errors. No repository-wide legacy refactor was done.
- **Validation:** Focused Vitest suite **46/46 PASS (8 files)**; `npx tsc --noEmit` PASS; `npm run build` PASS; hosted focused ESLint PASS with **0 errors and 4 Fast Refresh warnings** in the explanation-v2 feature. Full-repository lint baseline is unchanged; these warnings do not add errors.
- **Curriculum review:** French affine-function material is consistently labelled 3e and uses “fonction affine”, coefficient directeur `a`, ordonnée à l’origine `b`, and `f(x) = ax + b`. Teacher review remains required for exact level fit and wording against the [Édubase reference](https://edubase.eduscol.education.fr/fiche/22940).
- **Scope:** No merge, production deployment, Supabase changes, edits to TwoCards/CompactMathStepper, or Task D work.


### 2026-11-26 — LEDGER-010 Task D interactive intelligence catalog

- **Status:** TASK D COMPLETE — READY FOR REVIEW. Documentation-only audit and reconciliation; Task E implementation not started.
- **Audited branch heads:** main `5b5ea1de14c223b28f1838b105b6d82d0385cdf3`; release/v1-stabilization `d53af6c49d63fa8bffb9a939e3c5968267c21add`; feature/stuwy-explain-v2 `cec2b07a802844aacd789bd01e58d8316f73a1c4`; feature/explanation-v2-interactive-math `3fc22b11a3d595da53fe9b787daec475d3f233c4`; feature/guided-practice-lessons `a57846c388c904fff15bc374a13afa06f0d9f6db`; integration/stuwy-explain-v2 `828413a32af273cb1f2dbc27711f7c86f0574a23`. feature/v2-universal-tutor excluded.
- **Catalog:** Extended existing [TUTORLY_INTERACTIVE_INTELLIGENCE.md](https://github.com/UltraSaura/tutorly-navi/blob/72599d84a6c0ca0e185d79e27a55872249f8bbab/docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md) with cross-branch inventory, standardized module records, surface integration matrix, capability map, selection rules, proposed registry type, overlap analysis, backlog and evidence/reconciliation notes.
- **Verified integration distinction:** Existing main branch V1 lesson visuals/player and number-line practice have source call sites. Seven V2 activity kinds and LessonV2Player integration have Task C hosted evidence at accepted feature head. feature/stuwy-explain-v2 and feature/guided-practice-lessons contain additional module source but remain absent from the audited main/integration heads; treated as isolated. Branches diverge, so absence from an older tree is not described as deletion.
- **Validation evidence:** Task C hosted [run #45887495298](https://github.com/UltraSaura/tutorly-navi/actions/runs/45887495298) remains the accepted code evidence: 180/180 standalone browser checks, 40/40 actual LessonV2Player checks, five responsive widths and CM2 path; artifacts [15149678492](https://github.com/UltraSaura/tutorly-navi/actions/runs/45887495298/artifacts/15149678492). Task D did not rerun tests or claim new results.
- **Teacher review:** Exact 3e affine curriculum fit/wording remains open against Édubase 22940. Other capability mappings are inventory-level recommendations, not approvals.
- **Next actions:** Task E should review module IDs/schema/evidence semantics, V2 editor/preview support and isolated-branch integration choices. Task F should prioritize verified gaps and cross-module evidence/accessibility coverage.
- **Scope:** No application runtime code, protected branch, TwoCards, CompactMathStepper, Supabase or production deployment changed. PR #56 remains open/draft; no merge; Task E not started.

- **Catalog reconciliation follow-up:** final catalog documentation commit is `72599d84a6c0ca0e185d79e27a55872249f8bbab`; older IM-D02 browser counts/three viewport widths and preview URL are explicitly historical, and the affine demo entry uses the 3e label. The exact audit source head remains `3fc22b11a3d595da53fe9b787daec475d3f233c4`.


### 2026-11-26 — LEDGER-011 Task D management review and Task E gate
- Task D documentation accepted for planning. PR #56 open/draft at 72599d84a6c0ca0e185d79e27a55872249f8bbab; GitHub comparison against accepted Task C head 3fc22b11a3d595da53fe9b787daec475d3f233c4 shows 3 commits ahead, 0 behind and only docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md changed (+214/-6). No runtime differences in this comparison.
- Catalog and ledger reviewed; six audited heads and isolated vs integrated status documented. Individual module records have variable detail; fields not evidenced (including accessibility, curriculum, assessment and test results) must be treated as unknown, not inferred. No independent exhaustive source re-audit or new tests performed during management review.
- Task E follows canonical Section 8: teacher-style pedagogical validation, representative activity review, curriculum/evidence rubric and prioritized defects. Catalog D.07 suggestions for authoring adapters, runtime registry and lesson integration belong to later approved Task F scope, not E implementation. Do not implement new gap modules or consolidate branches in E.
- Remaining: teacher approval, final live preview commit alignment, legacy lint debt, actual production persistence and cross-branch integration. Task C hosted evidence remains 180/180 standalone and 40/40 player checks at accepted runtime tree. B.3 historical live review partial; final live visual review not claimed.
- Next E.01: evaluate nine V2 standalone activities and CM2 sample plus representative V1/isolated families where testable; record source-only/NOT RUN where not; use previously documented competitor observations, not unsupported claims. Produce rubric, examples, acceptance matrix and correction backlog; separate expert-style internal review from actual teacher sign-off. No runtime edits or production changes.


### 2026-11-26 — LEDGER-012 Task E pedagogical quality validation

- **Result:** TASK E PARTIAL — PEDAGOGICAL VALIDATION GAPS REMAIN. Documentation-only review; PR #56 remains open/draft. No runtime changes, tests/builds, merge, Supabase change, production deployment, or Task F implementation.
- **Report:** [STUWY_PEDAGOGICAL_VALIDATION_TASK_E.md](https://github.com/UltraSaura/tutorly-navi/blob/feature/explanation-v2-interactive-math/docs/STUWY_PEDAGOGICAL_VALIDATION_TASK_E.md), created at commit `18e8a93b8e664196126ae36a6445c037ecb13e6d). Existing catalog updated at feature branch commit `1b88aab80b8391b0e454aa22bc35385bba67b50e`; report links to the catalog and the catalog now links to this report.
- **Evidence reviewed:** Nine V2 scenarios plus the full five-step CM2 sequence were directly exercised in the simulated feature preview on 2026-11-26. The live review found equation operation/result instructions visible without opening “Pourquoi cette étape ?”; answer/recipe leakage in coordinate and affine challenges; tile/fraction selection answer-copy/guess routes; and a CM2 “Tu sais…” knowledge claim after one scaffolded worked example without independent transfer. Line-fit score encouraged trial-and-error but did not explain residuals or squared-error rationale; its computation was not independently verified.
- **Legacy review:** representative TwoCards, CompactMathStepper, number-line, PedagogicalVisual, count/place-value, add-across-ten, subtraction dots, equal-groups, guided-family, coordinate and STUWY subtraction components were inspected as SOURCE ONLY. No live fixture claim or scores. Branch heads/source details remain in the Task D catalog.
- **Curriculum:** the current affine preview consistently uses 3e / fonction affine / coefficient directeur a / ordonnée à l’origine b / f(x)=ax+b. The 2026 cycle-4 programme begins for 3e in 2028–29; the applicable programme depends on learner school year. Édubase 22940 is a Troisième example, not product approval. Teacher review remains required for exact level, vocabulary, prerequisites and sequence.
- **Scoring/evidence limitations:** report defines 20/15/15/10/10/10/10/5/5 weights, 0–5 anchors, a mandatory math accuracy gate and explicit NR/NV handling. No aggregate scores are issued where evidence is incomplete. This is internal expert-style evaluation, not teacher sign-off or a student outcome study.
- **Not rerun:** no Task E automated tests, build, accessibility/viewport/key/touch/drag/reduced-motion checks, source-only fixture tests, or production LessonV2Player review. Task C evidence remains inherited: [run #45887495298](https://github.com/UltraSaura/tutorly-navi/actions/runs/45887495298), 180/180 standalone and 40/40 player checks; [artifact](https://github.com/UltraSaura/tutorly-navi/actions/runs/45887495298/artifacts/15149678492).
- **Next action:** address P1 prompt-answer disclosure and mastery overclaim using existing activity schemas, then obtain human teacher review and verify line-fit mathematics and accessible input/evidence flows. Keep any adapters/editor/runtime registry in separately approved Task F. No new activity types recommended before these existing-module corrections.


### 2026-11-26 — LEDGER-013 Task E management review and corrective gate
- Reviewed Task E report on PR #56 head 1b88aab80b8391b0e454aa22bc35385bba67b50e, open/draft. Compared with Task D head 72599d84: only report (+242 lines) and catalog (+11 lines) changed. Task E review deliverable accepted; pedagogical acceptance remains PARTIAL. No independent live review or new tests in this management session.
- Priority E.09: separate teaching prompts from independent assessment; remove disclosed solution procedures (not legitimate question targets), add changed-value independent transfer checks for coordinate, affine, fraction selection/addition and tile activities, correct CM2 premature mastery language, preserve assisted/exposure evidence and completion gates. Use existing validated kinds/contracts; no new runtime registry, broad redesign, branch consolidation or production changes. Verify exact grading and no duplicate evidence. Include line-fit mathematical validation and residual explanation in E.09 if bounded; otherwise isolate it from approved lesson selection pending explicit follow-up. Correct report's scenario-level IM-06 residual-question misassignment (belongs to IM-09 line fitting). Teacher sign-off remains separate and cannot be fabricated.
- Run hosted regression suites at all five widths, preserve existing 180/180 standalone and 40/40 player baseline coverage, add new checks, verify current isolated preview SHA before live re-review. Source-only legacy modules remain unapproved for integration. Task F design may follow technical/pedagogical correction gate with explicit outstanding teacher review; no publication without approval.

### 2026-11-26 — LEDGER-014 Task E.09 pedagogical corrections and acceptance
- Updated [Task E pedagogical validation report](https://github.com/UltraSaura/tutorly-navi/blob/feature/explanation-v2-interactive-math/docs/STUWY_PEDAGOGICAL_VALIDATION_TASK_E.md) and [interactive intelligence catalog](https://github.com/UltraSaura/tutorly-navi/blob/feature/explanation-v2-interactive-math/docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md) at final feature-branch commit `626fa15a8778c350838b85a0b56df7e759832b7d`. PR #56 remains open and draft.
- Hosted final run [#45906195318](https://github.com/UltraSaura/tutorly-navi/actions/runs/45906195318), on that exact commit: **195/195 standalone checks** and **40/40 actual LessonV2Player fixture checks** passed at 320, 375, 390, 447 and 1280px. Production-built `/demo.html` smoke and complete five-step CM2 preview passed; no page errors. [QA artifact](https://github.com/UltraSaura/tutorly-navi/actions/runs/45906195318/artifacts/15158550074) contains 96 screenshots/reports (6.4 MB).
- The final run’s unit/build job passed 49/49 tests in 8 files, TypeScript, focused lint (0 errors; 4 Fast Refresh warnings) and build. Existing font resolution, chunk-size, and mixed static/dynamic Supabase import warnings remain. The hosted run validates the isolated fixtures and preview; it does not validate production persistence or long-term mastery writes.
- E.09 correction scope included the fraction conversion-phase runtime error; clearer targeted feedback and French wording; independent versus assisted transfer evidence; scenario resets and exact pointer-coordinate setup in browser checks; and the production smoke path updated for current concept/transfer stages. The initial failed hosted attempts exposed these defects and stale assertions; the final acceptance above is the passing evidence.
- Remaining requirements: human French mathematics teacher review of the 3e affine curriculum fit and changed learning content; applicability by school year; student comprehension/outcome study. No teacher approval or student learning effect is claimed.
- No merge, deployment, Supabase change, TwoCards/CompactMathStepper edit, or Task F implementation occurred.
- **Current status:** TASK E COMPLETE — READY FOR REVIEW. **Next action:** obtain teacher review before any curriculum approval or future Task F implementation.

### 2026-11-26 — LEDGER-015 Final E.09 commit and hosted-run reconciliation
- Final feature-branch head: `b2c7c3e87a9930232d03500b2f08fc7f51480f6f` (includes the Task E report/catalog status clarification). PR #56 remains open and draft; not merged.
- The exact-head hosted run [#45906620185](https://github.com/UltraSaura/tutorly-navi/actions/runs/45906620185) passed: **195/195 standalone checks**, **40/40 actual LessonV2Player fixture checks**, five widths (320/375/390/447/1280), production-built demo smoke, five-step CM2 preview and no page errors. Unit/build: 49/49 tests in 8 files, TypeScript PASS, focused lint 0 errors/4 Fast Refresh warnings, production build PASS.
- [Screenshot and QA artifact](https://github.com/UltraSaura/tutorly-navi/actions/runs/45906620185/artifacts/15156979900) contains 96 files (~6.4 MB).
- Clarification: the live Vercel preview was not refreshed or verified; the passing standalone smoke used the hosted CI server's production build. No production lesson persistence or long-term mastery writes were tested.
- Human review remains open for the French 3e affine fit, changed student-facing material and applicable curriculum year. No student learning-effectiveness claim or teacher approval is made.
- **Status:** TASK E.09 COMPLETE — READY FOR PEDAGOGICAL ACCEPTANCE. **Next:** teacher review, then separately approved curriculum follow-up. No Task F implementation, merge, deployment, Supabase change, TwoCards or CompactMathStepper edit occurred.


### 2026-11-27 — LEDGER-016 E.09 management verification and proposed Task F preparation
- Verified PR #56 open/draft at b2c7c3e87a9930232d03500b2f08fc7f51480f6f. Exact-head hosted run #45906620185 both jobs PASS; independently read logs: 195 standalone checks/0 failures, 40 player checks/0 failures, 49 unit tests in 8 files PASS, focused lint 0 errors/4 warnings. Artifact 15156979900 metadata confirms exact head; images not independently inspected. Production-built smoke passed, not live Vercel or production persistence.
- Reviewed Task E report section 14: canonical kind/module/scenario mapping, changed-value transfer, separate learningEvidence fields, line-fit residuals and attainable slider-grid optimum, CM2 wording/gate corrections documented. Technical readiness accepted; human teacher review and actual learning outcomes remain unverified. Historical qualitative scores not rescored.
- Proposed next F.00: verify exact-head isolated preview (refresh only within authorized non-production scope), prepare teacher review packet and record decisions; F.01: read-only lesson architecture audit/design preparation, reconcile canonical LearningSessionPlayer and existing V2/V2.1, teacher draft/publish, video and Tutor/Practice handoffs. No Task F runtime implementation or curriculum publication until separately authorized and required teacher review obtained, consistent with LEDGER-015. Later F phases are proposals, not approved implementation.
- No application code, deployments, Supabase, PR state or branch merges changed in this management review.

### 2026-11-27 — LEDGER-017 F.00–F.01 preview and architecture preparation
- Prepared documentation at feature commit [`c59eb0c191cd7cce7cd76944828b5d9f830a0c49`](https://github.com/UltraSaura/tutorly-navi/commit/c59eb0c191cd7cce7cd76944828b5d9f830a0c49): [F.01 lesson architecture audit](https://github.com/UltraSaura/tutorly-navi/blob/c59eb0c191cd7cce7cd76944828b5d9f830a0c49/docs/STUWY_LESSON_ARCHITECTURE_AUDIT_TASK_F.md), [French teacher evaluation packet](https://github.com/UltraSaura/tutorly-navi/blob/c59eb0c191cd7cce7cd76944828b5d9f830a0c49/docs/STUWY_TEACHER_EVALUATION_F00.md), plus links/status in the [interactive intelligence catalog](https://github.com/UltraSaura/tutorly-navi/blob/c59eb0c191cd7cce7cd76944828b5d9f830a0c49/docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md). No runtime source changed; PR #56 remains open and draft.
- **Preview verified:** [READY non-production preview](https://stuwy-mechcwccu-stuwy.vercel.app/demo.html), deployment source `389c97040c069b6938b3ad77704c7cdc8d3c7d2e`. The final E.09 SHA `b2c7c3e87a9930232d03500b2f08fc7f51480f6f` was not itself deployed; comparing trees shows only two documentation files changed, hence the preview runtime matches E.09. Browser review completed all nine standalone activities and five-step CM2 path, verified independent transfer examples and visible equation operation explanations without opening “Pourquoi cette étape ?”; no JS errors observed. The lab is simulated and non-persistent, not the production player. No deployment was created.
- Branch heads audited (Universal Tutor excluded): `main` `5b5ea1de14c223b28f1838b105b6d82d0385cdf3`; `release/v1-stabilization` `d53af6c49d63fa8bffb9a939e3c5968267c21add`; `feature/stuwy-explain-v2` `cec2b07a802844aacd789bd01e58d8316f73a1c4`; `feature/explanation-v2-interactive-math` `b2c7c3e87a9930232d03500b2f08fc7f51480f6f`; `feature/guided-practice-lessons` `a57846c388c904fff15bc374a13afa06f0d9f6db`; `integration/stuwy-explain-v2` `828413a32af273cb1f2dbc27711f7c86f0574a23`.
- Architecture findings: existing student route selects V2.1 level path, V2.0 player, or legacy rendering; V2.0 supports the seven validated interactive kinds, while current V2.1 validator rejects `interactive_activity`. Recommendation is an explicit shared backward-compatible contract/adapter reusing existing player(s), not a new player. Detailed activity evidence remains local; persistent mastery formulas should not change until data ownership/semantics are approved. `topic_lesson_versions` staging keeps drafts separate and publication is admin/validated/explicit-confirmation gated by RPC; no Supabase actions were performed.
- Unresolved references/requirements: canonical “Tutorly — Final Product & Adaptive Learning Architecture” and explicit V2.2 spec/runtime were unavailable; external ChatGPT-import workflow, draft editing and rejection UI were not verified/found. Human teacher review remains pending for grade fit, French content and transfer assessment; no teacher approval claimed. No automated tests were run in this documentation/design task. F.02+ implementation and teacher authorization remain separate gates; no Task F.02 started.

### 2026-11-27 — LEDGER-018 F.01A global fraction notation acceptance
- Implemented the shared safe KaTeX rendering standard and applied it across compatible Learn/V2 lesson, interactive activity, Tutor response, legacy fallback and representation paths. New lesson math should use safe LaTeX for fractions, powers, roots, negative values, operators, equations, parentheses and multi-step working; computation, input formats and grading remain separate. Plain numeric fractions are rendered vertically in visible text while ratios, URLs, dates, paths and student input values are protected. TwoCards and CompactMathStepper were not modified.
- Final source branch commit [844ce9e497c55d42d2f52a332b7b935ed2b70fc7](https://github.com/UltraSaura/tutorly-navi/commit/844ce9e497c55d42d2f52a332b7b935ed2b70fc7). The exact-source [non-production preview](https://stuwy-kflbkvmkw-stuwy.vercel.app/demo.html) is READY; Vercel metadata confirms source SHA 844ce9e497c55d42d2f52a332b7b935ed2b70fc7. No production deployment was made.
- Exact-head hosted Actions run [#46061878502](https://github.com/UltraSaura/tutorly-navi/actions/runs/46061878502) passed both jobs: **195/195 standalone browser checks** across 320, 375, 390, 447 and 1280 px; **40/40 LessonV2Player integration checks**; production-built demo smoke completed the selectable 3/4 fraction; no reported page runtime errors. Unit/build logs: **57 tests / 9 files PASS**, TypeScript PASS, focused ESLint 0 errors (4 Fast Refresh warnings), production build PASS. Existing bundle-size and mixed static/dynamic Supabase import warnings remain.
- Final screenshots and QA report: [artifact 15228458618](https://github.com/UltraSaura/tutorly-navi/actions/runs/46061878502/artifacts/15228458618). Historical baseline screenshots/QA: [artifact 15156979900](https://github.com/UltraSaura/tutorly-navi/actions/runs/45906620185/artifacts/15156979900). The final artifact contains viewport and CM2/equation screenshots; visual comparison of every artifact image was not separately performed. Browser acceptance evidence comes from hosted CI, including all five requested viewport widths.
- Test-driven fixes: equation transformation before/after strings now pass through the shared math renderer so fractional solutions display stacked; the fraction-demo browser assertion now selects a single KaTeX node despite multiple stacked fractions. Intermediate runs #46057781201 and #46061641584/#46061646151 failed; their causes were rendering/test locator defects and a truncated QA-script upload. Final run #46061878502 is the acceptance result.
- Remaining gaps: the separate Teacher/Admin preview on other branch scopes and unrelated independent renderers were not changed; these need explicit integration follow-up. French teacher review of the 3e affine-function content and broader pedagogical approval remain outstanding; no teacher approval is claimed. The preview is a non-persistent demo, not production lesson persistence. No database/Supabase record, published lesson, TwoCards, CompactMathStepper, PR merge or production setting was changed; PR #56 remains open and draft.
- **Status:** TASK F.01A COMPLETE — MATHEMATICAL NOTATION VALIDATED. Next: obtain teacher review and plan any out-of-scope renderer integrations separately; do not begin F.02 without its authorization.

### 2026-11-27 — LEDGER-019 F.01A management acceptance and F.02 design gate
- Independently verified PR #56 open/draft at 844ce9e497c55d42d2f52a332b7b935ed2b70fc7, hosted run #46061878502 both jobs PASS; logs confirm 195/195 standalone, 40/40 player, 57/57 unit tests across nine files, focused lint zero errors/four warnings. Artifact 15228458618 metadata matches exact head; individual images not independently inspected.
- Vercel deployment dpl_AVBERPD3RRxc8yCsHwX9FgtM5miW READY, target null, exact GitHub source SHA 844ce9e497c55d42d2f52a332b7b935ed2b70fc7, https://stuwy-kflbkvmkw-stuwy.vercel.app/demo.html . Current preview version alignment gap resolved; no live interactive rerun in this management session.
- Reviewed F.01 architecture audit: V2.1 level path wraps LessonV2Player but rejects interactive_activity; V2.0 fallback normalization also omits that kind. Recommend F.02 contract decision/design first, preserving existing four-level architecture, V2.0 and legacy reads, shared safe math renderer, teacher version workflow and current mastery semantics. F.03 adapter implementation remains separately authorized. Missing canonical architecture and explicit V2.2 reference must be located or treated as unresolved, not reconstructed. Human teacher approval remains pending and gates curriculum publication; no runtime implementation authorization inferred from this review.
- Remaining: separate Teacher/Admin renderer paths, external draft import, evidence persistence, teacher approval, legacy lint debt. No code, deployments, database, published records, PR state or merges changed in this review.

### 2026-11-27 — LEDGER-020 F.02 unified lesson contract design
- Documentation-only design committed on feature branch at [b8942fa987e71b98c8954c5ecdbcdbfedc92b099](https://github.com/UltraSaura/tutorly-navi/commit/b8942fa987e71b98c8954c5ecdbcdbfedc92b099): [unified lesson contract proposal](https://github.com/UltraSaura/tutorly-navi/blob/b8942fa987e71b98c8954c5ecdbcdbfedc92b099/docs/STUWY_UNIFIED_LESSON_CONTRACT_TASK_F02.md) and [interactive intelligence catalog](https://github.com/UltraSaura/tutorly-navi/blob/b8942fa987e71b98c8954c5ecdbcdbfedc92b099/docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md). No runtime source, published content, database, deployment or PR state changed.
- Recommended contract: preserve four-level V2.1 and reuse LessonV2Player; validate V2.1 interactive_activity through the current InteractiveActivitySchema; strictly validate each V2.0 normalized block rather than broadening an unchecked type allow-list. No new player, activity registry/kind or lesson engine.
- The proposal includes a complete four-level CM2 fraction-addition JSON example and annotated teaching sequence. Both JSON examples parse; the sample has four levels, only fraction-select/fraction-bar activities, and one existing mastery_check block per level. Objective IDs are explicit placeholders, so the sample is not import-ready; the V2.1 validator at F.01A rejects interactive_activity until F.03. No full validator/test suite was run for this documentation-only task.
- Source audit confirmed the F.01A feature tree contains lesson generator/V2.1 contracts, LessonV2Path, LessonV2Player and interactive host, but not the lesson staging documentation/service/admin workflow or topic_lesson_versions migrations. Those existing files were verified on main head 5b5ea1de14c223b28f1838b105b6d82d0385cdf3 and feature/guided-practice-lessons head a57846c388c904fff15bc374a13afa06f0d9f6db. F.03 must reconcile ancestry/PR base and reuse the existing workflow if available; do not recreate it or use the legacy direct-to-topic generation write.
- The canonical “Tutorly — Final Product & Adaptive Learning Architecture” and an explicit V2.2 specification/runtime were not found in tracked source, supplied files or repository searches. Details remain unresolved; none were reconstructed. The current Cycle 3 programme is in application to CM2 from rentrée 2026–2027 ([BO 16/2025](https://www.education.gouv.fr/bo/2025/Hebdo16/MENE2504620A), [Éduscol resources](https://eduscol.education.gouv.fr/5712/ressources-d-accompagnement-du-programme-de-mathematiques-au-cycle-3)); exact objective binding and teacher approval remain pending.
- Evidence semantics remain unchanged: exposure, guided completion, assisted success, independent success and transfer stay distinct; current activity evidence is not proven durable across refresh/unmount; level score/mastery callbacks and activity analytics are separate. No persistent mastery/XP formula or database schema changes proposed.
- **Status:** TASK F.02 COMPLETE — CONTRACT READY FOR REVIEW. Recommended next task: review/resolve the canonical architecture and workflow-branch questions, then separately authorize F.03 validator/parser adapter and regression tests. No F.03 implementation started.

### 2026-11-27 — LEDGER-021 F.02 management review and F.03 proposed implementation scope
- Verified PR #56 open/draft at b8942fa987e71b98c8954c5ecdbcdbfedc92b099, base parent. Comparison with accepted F.01A 844ce9e shows documentation only: unified contract +409 lines and catalog +9 lines. Reviewed proposal; accepted for technical planning, not curriculum publication or human teacher approval. Reference JSON has placeholder objective IDs and is not import-ready.
- Exact branch comparisons (interactive head ahead/behind): main 5b5ea1de 191/408; guided-practice a57846c3 191/485; integration 828413a3 191/423; parent 55f30ecc 191/0. Common merge base 55f30eccc725a832463373dc85f0ce78cb0b229f. Existing staging workflow resides on main/guided, not current feature tree. No blanket merge/rebase or recreation of draft/version workflow recommended.
- Proposed F.03: isolated validator/parser compatibility on current feature branch only, reuse InteractiveActivitySchema and LessonV2Player, strict normalized per-block validation with legacy regression fixtures and fail-closed malformed modern payload handling, seven-kind V2.1 fixtures and complete four-level CM2 test fixture (no actual objective writes). Preserve F.01A math rendering, evidence, thresholds and current mastery semantics. Record workflow owning-branch integration plan and test shared validation parity where possible; if actual workflow integration unavailable, report gap, do not claim end-to-end authoring acceptance. No imports, live Supabase, protected merges, production or new player/registry. F.04 and broader consolidation remain separately authorized.
- Missing canonical architecture/V2.2 documents, actual objective mapping, teacher review, production persistence and eventual branch integration remain open. No runtime changes or tests executed during this management review; F.03 implementation is a proposed next task for owner authorization.


## LEDGER-022 — Task F.03 interactive lesson compatibility (27 Nov 2026)

**Status:** isolated feature-branch implementation passes hosted technical acceptance. Cross-branch teacher staging/publication integration and human curriculum approval remain outstanding; do not describe this as production integration.

- **Implementation branch:** `feature/explanation-v2-interactive-math`; starting SHA `b8942fa987e71b98c8954c5ecdbcdbfedc92b099`; final documentation-complete head `c38af81e32bdd30614d4d4407056e524f655e040`. Runtime implementation commit: `a8d5ba301e0f1846edd17f45eb0b5e0fbc3590de`. The final hosted workflow ran on the final head and passed.
- **PR #56:** remains open and draft, base remains `parent`; no retarget, merge or branch reconciliation was performed.
- **Branch preflight:** at F.02 head, common base with `main`, `feature/guided-practice-lessons`, `integration/stuwy-explain-v2`, `feature/stuwy-explain-v2` and `release/v1-stabilization` was `55f30eccc725a832463373dc85f0ce78cb0b229f`. The feature branch was 191 commits ahead and respectively 408, 485, 423, 467 and 403 behind those branches; parent was 191 ahead / 0 behind. No blanket merge, rebase, cherry-pick or force push was used.
- **Implementation:** V2.1 validation accepts `interactive_activity` only through the existing `InteractiveActivitySchema` for exactly seven kinds: `fraction-select`, `fraction-bar`, `coordinate-plane`, `algebra-tiles`, `linear-function`, `line-fit`, `equation-decomposition`. Nested field errors are actionable; duplicate block/activity IDs are rejected. V2.0 parsing strictly validates canonical and harmlessly normalized content and fails closed for invalid modern content. Invalid versioned lessons do not fall through to legacy rendering. The player path remains `LessonContentStudent → LessonV21Path → LessonV2Player → InteractiveActivityHost`; no player, runtime registry, database schema or persisted lesson was added.
- **Fixtures:** `src/features/explanation-v2/fixtures/cm2FractionLessonV21.fixture.ts` holds the isolated four-level CM2 lesson; objective IDs are test placeholders. `v21ActivityFixtures.ts` covers all seven activity kinds. Browser QA found and fixed an end-of-path state bug caused by `findIndex` returning `-1` when all levels were completed.
- **Hosted acceptance:** [GitHub Actions run 46074766820](https://github.com/UltraSaura/tutorly-navi/actions/runs/46074766820), exact final head `c38af81e32bdd30614d4d4407056e524f655e040`, passed. Counts: **195/195 standalone browser checks**, **80/80 LessonV2Player checks** (seven kinds and full CM2 path, with progression gates, keyboard/touch and reduced-motion coverage at 320, 375, 390, 447 and 1280px), **6/6 production-built demo checks**, and **93/93 unit tests**. TypeScript, focused lint, production build, demo verification and artifact upload passed. [QA screenshots/report artifact 15233819256](https://github.com/UltraSaura/tutorly-navi/actions/runs/46074766820/artifacts/15233819256).
- **Preview:** Vercel READY non-production [preview demo](https://stuwy-jwxvfnvfa-stuwy.vercel.app/demo.html), exact source SHA `c38af81e32bdd30614d4d4407056e524f655e040`. It is the simulated demo route; it does not prove staging workflow integration or production persistence.
- **Workflow integration limitation:** `lessonVersionWorkflow.ts`, staging page/panel and guarded publication migrations remain on `main` / `feature/guided-practice-lessons`, absent from this feature tree. The validator supports the staging prerequisite format, but no workflow or publisher was copied/recreated. The separate `supabase/functions/generate-lesson-content/lesson-v21-contract.ts` validator remains incompatible with interactive blocks and is not an approved import path. Reconcile shared validation in the workflow-owning branch as a separately authorized task; external ChatGPT draft import remains F.04. No Supabase reads or writes occurred.
- **Evidence/approval limits:** detailed activity evidence remains local and may be lost on refresh/unmount. No persistent mastery formula, XP, database schema or published lesson changed. Real curriculum objective IDs still need binding and a human teacher must review fit, language and pedagogy. The canonical architecture reference and explicit V2.2 spec remain unavailable. No teacher approval or production readiness is claimed.
- **Documentation:** final feature-branch docs are at `c38af81e32bdd30614d4d4407056e524f655e040`: [F.02 contract](https://github.com/UltraSaura/tutorly-navi/blob/c38af81e32bdd30614d4d4407056e524f655e040/docs/STUWY_UNIFIED_LESSON_CONTRACT_TASK_F02.md), [F architecture audit](https://github.com/UltraSaura/tutorly-navi/blob/c38af81e32bdd30614d4d4407056e524f655e040/docs/STUWY_LESSON_ARCHITECTURE_AUDIT_TASK_F.md), [interactive intelligence catalog](https://github.com/UltraSaura/tutorly-navi/blob/c38af81e32bdd30614d4d4407056e524f655e040/docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md).

**Next action:** separately authorize targeted reconciliation of the existing staging workflow/shared validators with this feature. Keep objective binding and teacher review as explicit gates. Do not build another lesson engine or write directly to `topics.lesson_content`.


### 2026-11-27 — LEDGER-023 F.03 management acceptance and F.04 integration gate
- Verified PR #56 open/draft at c38af81e32bdd30614d4d4407056e524f655e040 targeting parent. Hosted run 46074766820 both jobs PASS; logs independently confirm 195/195 standalone, 80/80 player and 93/93 unit tests across 11 files, focused lint 0 errors/4 warnings. Six demo checks reported in ledger; smoke step passed. Artifact 15233819256 metadata matches exact head; images not inspected. Exact-head Vercel preview reported READY in LEDGER-022, not independently rechecked here.
- F.03 isolated technical acceptance confirmed. Reopened main source: lessonVersionWorkflow.ts already exports validateLessonVersion, saveDraftVersion, buildDraftInsertPayload, validateSavedDraft and publishValidatedDraft; uses staging prerequisite format and guarded RPC. StagingLessonVersionPanel already checks existing active versions. StagingLessonWorkflowPage already previews via LessonV2Player. Separate Edge validator remains a compatibility boundary. Do not duplicate these workflows or use direct-to-topic legacy generation.
- Proposed F.04A: reconcile only required interactive/player/shared-validator changes onto a separately authorized integration candidate based on current workflow-owning main, compare guided-practice enhancements and preserve all existing behavior; no blanket merges, PR #56 retargeting, protected branch writes, deployment or live data. Use local/mocked fixture tests to establish staging/admin/Edge validation parity before F.04B external ChatGPT import. If branch reconciliation cannot be safely proven, stop with exact conflicts and options. F.04B draft import must use existing version workflow, explicit topic/real objective binding, duplicate protection, permission checks and no provider calls or publication. Teacher approval and persistent evidence remain distinct gates.
- No runtime changes or new tests executed in this management review; no Supabase access or production changes. Proposed integration branch and implementation require owner authorization.


### 2026-11-28 — LEDGER-024 F.04A execution environment blocker
- Codex reported unavailable execution environment before repository inspection or modifications. Correct classification: BLOCKED — ENVIRONMENT UNAVAILABLE; no branch or contract conflict established, no tests executed.
- Management independently verified remote heads: main 5b5ea1de14c223b28f1838b105b6d82d0385cdf3; guided-practice a57846c388c904fff15bc374a13afa06f0d9f6db; interactive c38af81e32bdd30614d4d4407056e524f655e040; integration/stuwy-explain-v2 828413a32af273cb1f2dbc27711f7c86f0574a23; feature/stuwy-explain-v2 cec2b07a802844aacd789bd01e58d8316f73a1c4; release/v1-stabilization d53af6c49d63fa8bffb9a939e3c5968267c21add. Proposed integration/stuwy-interactive-lessons ref lookup returned GitHub 422 no commit found. PR #56 remains open/draft targeting parent at accepted head. No new branch created in management review.
- Next: restart Codex in repository-connected execution workspace; rerun F.04A.01 preflight, confirm clean checkout and candidate branch absence/existence, inspect dependencies and conflicts before approved isolated integration. Do not repeat F.03 or label untested conflicts as confirmed. No runtime changes, deployment, Supabase or protected branch changes. Ledger-only update.


### 2026-11-28 — LEDGER-025 F.04A execution recovery and integration candidate
- Environment verified: repository and origin accessible, Git/fetch/npm available, locked dependencies installed, full tests/build executable. Reconfirmed all six manager-provided branch heads and PR #56 open/draft targeting `parent`. `integration/stuwy-interactive-lessons` was absent and created from exact `main` SHA `5b5ea1de14c223b28f1838b105b6d82d0385cdf3`.
- No merge base exists between current `main` and the accepted interactive source branch. This is branch-history divergence, not a code conflict. Integration was performed as reviewed additions/targeted edits on the main-based candidate. No protected branch, PR #56, Supabase data/schema, publication or production deployment was changed.
- Hosted-validated runtime commit: `bb112213984b654e1ca39f6af1dbd3c5996a94f8` on `integration/stuwy-interactive-lessons`. Hosted run [46097232509](https://github.com/UltraSaura/tutorly-navi/actions/runs/46097232509) passed: **195/195** standalone browser checks, **80/80** LessonV2Player checks, five read-only teacher-preview viewport scenarios at 320/375/390/447/1280px, four production-built demo smoke checks, 148 focused hosted unit tests, TypeScript, focused lint, Deno shared browser/Edge validator check, production build and artifact verification. Full local unit suite: **1,186/1,186**. [Screenshot/report artifact 15243767587](https://github.com/UltraSaura/tutorly-navi/actions/runs/46097232509/artifacts/15243767587).
- Documentation-only candidate head: `984c92000913a62911a7c36c7519bf88c725140a`; its tree preserves the hosted-validated runtime files unchanged. Report and updated catalog are available at [F.04A report](https://github.com/UltraSaura/tutorly-navi/blob/984c92000913a62911a7c36c7519bf88c725140a/docs/STUWY_LESSON_WORKFLOW_INTEGRATION_TASK_F04A.md) and [interactive intelligence catalog](https://github.com/UltraSaura/tutorly-navi/blob/984c92000913a62911a7c36c7519bf88c725140a/docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md).
- Vercel produced READY non-production previews from the same runtime SHA: [Stuwy demo](https://stuwy-opw4x6kas-stuwy.vercel.app/demo.html) and app preview `tutorly-navi-608guafop-stuwy.vercel.app`. CI teacher-preview checks use local fixture data and confirmed no Supabase writes; they do not verify a signed-in teacher account or live staging data.
- Integration preserves `lessonVersionWorkflow.ts`, staging UI, `topic_lesson_versions` migrations, publication RPC guards and existing filters. Browser/Edge activity validation shares the existing seven-kind `InteractiveActivitySchema`; staging validators, geometry checks, and preview read-only behavior passed regression checks. Details: `docs/STUWY_LESSON_WORKFLOW_INTEGRATION_TASK_F04A.md` and updated `docs/TUTORLY_INTERACTIVE_INTELLIGENCE.md` on the candidate branch.
- Remaining gates: real curriculum objective ID binding; human teacher/curriculum review; live authorized teacher workflow and persistence verification; separate production-line reconciliation. No production integration or approval is claimed.
- Next recommended task: F.04B external ChatGPT JSON import as a new draft through the existing workflow only, with objective binding, duplicate-draft protection, validation and explicit teacher publication safeguards. Do not use direct-to-topic generation or call a paid AI API.


### 2026-11-28 — LEDGER-026 F.04A management acceptance and F.04B draft import gate
- Verified integration/stuwy-interactive-lessons head 984c92000913a62911a7c36c7519bf88c725140a; compare against tested runtime bb112213984b654e1ca39f6af1dbd3c5996a94f8 shows four documentation files only. Hosted run 46097232509 both jobs PASS; actual logs confirm 195/195 standalone, 80/80 player, 148/148 focused tests in 16 files, lint 0 errors/4 warnings. Deno/shared validator, build and browser smoke steps passed. Full local 1186/1186 and four smoke checks reported by implementation report; not independently rerun. Artifact 15243767587 matches runtime SHA; screenshot images not inspected. PR #56 remains open/draft targeting parent at c38af81.
- F.04A integration candidate accepted for technical development. Recommend using integration/stuwy-interactive-lessons for F.04B and subsequent lesson work; preserve source feature branch and PR #56. Current report's no-common-merge-base statement conflicts with earlier comparison metadata in LEDGER-021; do not infer ancestry without fresh Git verification. No consolidation performed here.
- Inspected actual candidate saveDraftVersion: validates via validateLessonVersion, authenticates user and inserts draft in existing topic_lesson_versions. F.04B should reuse that workflow, enforce existing authorization/RLS, check real topic/objective binding and active-version duplicate protection, add explicit preflight/dry-run preview, safe file/paste JSON intake, source/language metadata using supported fields, and provider-free export/generation instructions. Test race/duplicate behavior; if atomic protection requires schema changes, report separately, do not apply migration. No direct topic writes, automatic approval/publication, live database writes or paid AI calls during implementation acceptance. Live staging pilot requires separate authorization.
- Teacher review, actual objective binding, signed-in live staging workflow and persistent evidence remain open. No new runtime tests or code changes in this management review. F.04B proposed for owner authorization.


### 2026-11-28 — LEDGER-027 Application development resumes; automation is not a gate
- Owner explicitly directed that automation must not delay application development. Pause further orchestrator implementation and preserve existing work in UltraSaura/ai-development-orchestrator (last reviewed draft PR #4 head cad92eacb0ca633c697739b2fe7a658786f3bf1d; live pilot not accepted). No separate paid API or credit purchases.
- Reverified Stuwy integration/stuwy-interactive-lessons at 984c92000913a62911a7c36c7519bf88c725140a. F.04A remains technically accepted per LEDGER-026; do not repeat. Resume F.04B directly via local VS Code Codex, using existing branch and existing draft workflow. Full autonomy is optional, not a release dependency.
- Retain existing curriculum binding, teacher approval, no live writes/migrations, protected branch and production release gates. F.04B implementation and deterministic tests may proceed; live staging acceptance remains separately gated. No runtime changes or tests performed by this management update.

### 2026-11-28 — LEDGER-028 F.04B external ChatGPT draft import implementation
- Implemented on the existing `integration/stuwy-interactive-lessons` branch from accepted F.04A head `984c92000913a62911a7c36c7519bf88c725140a`; implementation commit `0496e8de6b1167b3fed074f67a1ceb93ba8e9f77`, hosted-QA report update `8a72911f`.
- Added provider-free external envelope parsing and validation in `src/services/externalLessonImport.ts`. Valid JSON is parsed verbatim; malformed JSON, wrong topic/country/grade/subject/language, missing linked objective IDs, non-four-level content, duplicate identifiers, incomplete pedagogy and invalid activity payloads are rejected before persistence. The existing `validateLessonV21`, `validateLessonVersion`, and seven-kind `InteractiveActivitySchema` remain the validators.
- Extended the existing staging teacher page with curriculum-linked objective loading, language selection, copyable ChatGPT generation brief, JSON paste/file import, pre-insert validation and new-draft-only save through `saveDraftVersion`. Preview remains the existing read-only `LessonV2Player`; explicit teacher validation/publication is unchanged. No `topics.lesson_content` writes, publication, migration, TwoCards, CompactMathStepper, production deployment or paid AI call occurred.
- Local evidence: TypeScript PASS; production build PASS; F.04B import tests 6/6 PASS; existing focused staging tests 32/32 PASS. Full lint remains blocked by the repository baseline (1,067 existing errors); no new import-service error was identified.
- Hosted evidence: GitHub Actions [run 46176974492](https://github.com/UltraSaura/tutorly-navi/actions/runs/46176974492), exact head `0496e8de6b1167b3fed074f67a1ceb93ba8e9f77`, both `unit-and-build` and `browser` jobs PASS; screenshot/report artifact [15276371429](https://github.com/UltraSaura/tutorly-navi/actions/runs/46176974492/artifacts/15276371429). This validates the existing hosted technical/browser workflow, not signed-in teacher persistence.
- Status: **F.04B PARTIAL**. Remaining gates are authorized teacher review, signed-in live draft persistence, and database-level atomic active-draft protection. The current schema lacks a unique active-draft index; no migration was added under the no-live-migration restriction. Existing CM2 fixture remains non-persistent with placeholder objective IDs and is not an import-ready curriculum record.

### 2026-11-28 — LEDGER-029 F.04B review and combined F.05 delivery
- Verified integration head 8a72911fd90cfad889ac5c84ae85f9f9b3cef269; exact tested implementation 0496e8de6b1167b3fed074f67a1ceb93ba8e9f77; head delta is F.04B report only. Hosted run 46176974492 both jobs PASS, including focused lint, TS/build, Deno parity and browser QA. Artifact 15276371429 matches tested SHA; images not inspected. Reported 6/6 import and 32/32 focused tests not independently rerun. No new preview URL verified.
- Source review found import action validates and saves in one click, then redirects to preview; required pre-save dry-run/read-only preview is missing. Selected language is not compared with envelope language; nested level objective IDs are not explicitly checked against actual linked objective set by external validator (verify downstream checks); topic objective fetch needs stale-response/error handling. Generation brief gives outline rather than full executable nested schema/examples. Fix these in F.05 alongside teacher editing/rejection/validation and real curriculum-bound example, dedicated import UI regression, safe duplicate handling. Inspect language persistence and existing filters; do not claim human approval or live persistence. Prepare/test atomic duplicate protection migration locally only, accounting for historical published versions, language policy, existing duplicates and revision lifecycle; no live apply. Request non-production preview from exact tested commit; no production deployment. Continue direct app development; no orchestration work. No runtime modifications or live database actions by manager.
### 2026-11-28 — LEDGER-030 F.05 teacher review, editing and approval implementation
- Continued on the existing `integration/stuwy-interactive-lessons` branch; no further work was started on `ai-development-orchestrator`. F.04A was not repeated.
- Implemented F.05 teacher controls around the existing version workflow: technical validation, draft-only structured JSON editing, required-reason rejection, immutable validated/published editor state and explicit publication confirmation. External imports now require the selected language and every nested level to use actual linked curriculum objective IDs.
- Added the complete ChatGPT generation brief, status/language filters, a read-only four-level player preview, and the real French CM2 fractions fixture bound to topic `b8c901c9-839c-47e1-b416-70d833b7df01` and its linked objective IDs. The fixture passes the actual external import validator.
- Prepared but did not apply `supabase/migrations/20261128190000_lesson_version_language_and_atomic_drafts.sql`. It adds language/rejection metadata and fail-closed database-level uniqueness for one active draft/validated version per topic/language. No live database write or migration was performed.
- Local evidence: TypeScript PASS; production build PASS; focused tests **40/40 PASS** across external import, lesson workflow and staging workflow suites; `git diff --check` PASS. Build output contains only existing font/chunk warnings. Focused ESLint still reports the repository’s existing `no-explicit-any` debt in these legacy workflow files/tests; full lint remains blocked by the known baseline.
- F.05 remains **PARTIAL** until the final commit is pushed and hosted CI/preview evidence is available, the migration is separately authorized and applied, and a signed-in teacher completes live import → preview → edit/reject/validate → explicit publish acceptance. No automatic approval/publication, paid AI call, production deployment, TwoCards or CompactMathStepper change occurred.


### 2026-11-28 — LEDGER-031 F.05 management review and F.06 next
- Verified integration head 6e66adf8b0738754521abea05c2acf0394d26079, 10 changed files, report, fixture and migration. Direct Actions REST query (push event, absent from PR-filtered helper) found run 46196642670, completed success for exact SHA. Vercel combined statuses both successful; reported preview https://tutorly-navi-21t3r2q4m-stuwy.vercel.app; no signed-in browser verification. Local 40/40 reported not independently rerun.
- Fixture Les fractions CM2 contains 4 levels, 6 blocks each, 10 linked UUIDs reported actual; live curriculum identity not independently checked. F05 remains partial for staging migration, teacher acceptance and persistence. Migration adds language default fr, rejection reason and partial unique topic/language index for draft/validated; not applied or locally DB-tested. Review historical language backfill and single published topic slot; UI duplicate checks currently still span all languages and published statuses. Import file/language changes must invalidate validated snapshot and save must revalidate current topic/language; teacher technical validation is not separately recorded pedagogical approval. JSON editing must recheck objective binding and protect against stale edits. Resolve these targeted safeguards before live writes/publication; no live migration authorized.
- Next F.06 persistent learning evidence, reuse existing learningAnalytics, objective_mastery, user_learning_progress and player evidence distinctions; audit actual schema and RLS, implement local/mocked tests and prepare migrations only if necessary. Preserve XP/mastery behavior and readOnly no writes; distinguish exposure, assisted, independent and transfer. F.07 resume/progression remains next. Continue direct app work while read-only teacher preview evaluated; no orchestrator detour. No runtime or database changes made by manager.

### 2026-11-28 — LEDGER-032 F.06 persistent learning evidence implementation
- Implemented on `integration/stuwy-interactive-lessons` from F.05 head `6e66adf8b0738754521abea05c2acf0394d26079`; exact commit `88af8d420589e53797abfe1e316a9d737cdb0546`. No work was started on `ai-development-orchestrator`; no protected merge, production deployment or live database mutation occurred.
- Audited the live Supabase schema read-only. `objective_mastery`, `user_learning_progress`, `lesson_sessions` and `curriculum_task_attempts` have RLS; the live project has no `learning_interaction_events` table. The prepared migration `supabase/migrations/20261128223302_persistent_learning_evidence.sql` creates the canonical event table, opaque session/event sequencing, objective/version/activity links, bounded metadata, idempotent event upsert and fail-closed RLS. It was not applied. Historical incompatible event migrations and language backfill remain owner-reviewed migration work.
- Added subscription/provider-free evidence recording behind `VITE_ENABLE_LEARNING_EVIDENCE`, with local retry outbox and reconciliation. The shared lesson player records exposure, demonstration, guided, incorrect, correct, hint, assisted, independent, answer disclosure, transfer and completion-check evidence for all seven existing activity types; read-only preview emits no evidence and existing XP/mastery behavior is unchanged. F.05 targeted safeguards were also completed: current-context revalidation before save, import invalidation, objective binding on edits, optimistic stale-edit protection, language-aware draft checks and distinct human approval/server publication gating.
- Local evidence: TypeScript PASS; full Vitest **1,196/1,196 PASS**; focused F.06/workflow/player tests **67/67 PASS**; evidence-service ESLint PASS; production build PASS; browser preview/activity QA PASS at 320/375/390/447/1280px with no Supabase writes. Generated screenshots/report remain local under `qa/screenshots/` and are not committed.
- Status: **F.06 PARTIAL**. Remaining gates are hosted CI/preview evidence for `88af8d42`, owner-authorized application of the prepared migration after review, signed-in student persistence/RLS/retry verification, and human acceptance of the live workflow. Do not start F.07 or apply the migration until separately authorized.


### 2026-11-29 — LEDGER-033 F.06 management review and F.07 recommendation
- Verified integration head 88af8d420589e53797abfe1e316a9d737cdb0546, exact push CI run 46197936528 completed success, unit-and-build job 141143313315 and browser job 141143313534 success, artifact 15284258934 matches SHA; both Vercel combined checks success. Local 1196/1196 and 67/67 reported, not independently rerun; F06 report lists differing focused counts (57 and 20), reconcile test scopes. No screenshots inspected or signed-in persistence verified.
- Reviewed evidence service, migration, path and player. F06 technical implementation delivered, live acceptance pending. Feature flag defaults off. Before enabling: fix shared outbox cross-account isolation and concurrent append/flush loss, thrown network failures, explicit overflow handling, stable logical event identity and per-session sequencing across resume, duplicate activity outcomes and objective attribution (currently all level objective IDs), distinguish unavailable/disabled from empty evidence and avoid treating historic errors as permanent reinforcement. Verify version context from real learner entry. Migration legacy branch needs actual PostgreSQL replay, constraints/FKs/event_id uniqueness, all old policies and event-class pairing/metadata validation; no live apply. Client-generated evidence is not trusted grading.
- Recommend F.07 resume/progression and next learning recommendations, with targeted F06 correctness fixes and F08 consolidated staging acceptance preparation. Preserve legacy paths, XP/mastery formulas, readOnly isolation and existing human approvals. No orchestrator work, no live database changes or production release. No runtime edits by manager.

### 2026-11-29 — LEDGER-034 F.07 progression, resume and recommendation implementation
- Implemented on `integration/stuwy-interactive-lessons`; exact commit `cda50ba6ee449a61a6fbff123e5301a72dd7739f`, pushed from F.06 `88af8d420589e53797abfe1e316a9d737cdb0546`. Existing lesson player, mastery formula, XP path, seven activity types and read-only teacher preview were preserved. No orchestrator work, live migration, protected merge or production deployment occurred.
- Wired version-keyed lesson checkpoints into the existing player and resume hook. Refresh/navigation recovery preserves the sequence position, pending answer, attempts, hints, prerequisite state, interactive activity progress, mastery answers/results and logical session ID; incompatible lesson content is rejected by the checkpoint version key. Published lesson-version IDs are read from the existing published-version workflow when available.
- Corrected F.06 seams identified in LEDGER-033: per-student evidence outboxes, serialized append/flush, thrown-error handling, explicit overflow results, stable logical event IDs, persisted session sequencing, optional activity objective attribution and disabled/unavailable/empty evidence states. Historical incorrect objectives are separated from unresolved reinforcement objectives.
- Added deterministic recommendation presentation to the existing Learn page with Continue and Recommended Next cards. The existing recommendation function now receives filters and has a curriculum/mastery-only fallback when evidence or the function is unavailable; no AI call or unsupported mastery percentage is introduced.
- Prepared `supabase/migrations/20261129131428_f07_progress_resume_constraints.sql`. It refuses silent duplicate cleanup and adds one partial unique index for resumable progress and one for lesson completion, preventing duplicate XP/completion at the database boundary after owner-reviewed application. F.06 and F.07 migrations remain unapplied.
- Local evidence: TypeScript PASS; full Vitest **1,196/1,196 PASS**; focused player/evidence **17/17 PASS**; focused lint for new F.07 surfaces PASS; production build PASS; existing browser QA PASS at 320/375/390/447/1280px with read-only no-write verification. Local PostgreSQL lint was attempted but Docker/Postgres 54322 was unavailable.
- Hosted state at handoff: Vercel deployments for the exact SHA were still `BUILDING`/`QUEUED`; GitHub combined status showed both Vercel checks pending and the Actions connector exposed no push-triggered run. No hosted PASS is claimed. F.08 checklist prepared at `docs/STUWY_F08_STAGING_ACCEPTANCE_CHECKLIST.md`.
- Status: **F.07 PARTIAL** pending hosted CI/preview completion, isolated PostgreSQL migration replay, owner-authorized migration review/application, signed-in cross-device/session-isolation acceptance and live evidence/recommendation verification.


### 2026-11-29 — LEDGER-035 F.07 management review and F.08 next
- Verified integration head cda50ba6ee449a61a6fbff123e5301a72dd7739f, exact push CI 46266508205 success, unit/build 141357560424 and browser 141357560735 success; artifact 15312606770 matches SHA; both Vercel combined checks success. Local 1196/1196 reported, not independently rerun; screenshots and signed-in student behavior not inspected.
- Reviewed F07 report, F08 checklist, resume hook, player, evidence service and progress migration. Full checkpoint is local only; DB stores card index, not versioned full state, and per-level DB resume is disabled by default. Version key must protect legacy positional restore too; verify account/level/version transitions, hydration-before-write, readOnly completion clear, concurrent saves and completion/XP idempotency. Evidence online flush is not serialized with append, and metadata remains denylist-based; verify actual auth/learner switching, temporal evidence and multi-tab retries. Recommendation fallback and published availability require signed-in validation. Partial unique indexes alone do not prove XP exactly-once. Resolve concrete defects as part of F08, not another architecture phase.
- F08 next: use existing checklist; isolated PostgreSQL replay of F05/F06/F07 and historical migrations, read-only staging project identity/schema/duplicate audit, exact migration/rollback and scoped test account/fixture plan; separate explicit owner approval before any remote writes, migration, feature-flag activation or publication. Signed-in teacher/student and two-account acceptance, full version-aware recovery and actual activity state, all seven activities, screenshots, exact-SHA CI. No production or protected merges; no orchestrator. F07 remains partial until these gates pass. No runtime/database changes by manager.


### 2026-11-29 — LEDGER-036 F.08 consolidated acceptance package
- Implemented and pushed exact commit `4c96ae04c84c0316ea67162a663bb176155e65d9` on `integration/stuwy-interactive-lessons`. The implementation preserves existing lesson/player architecture and adds only targeted F.08 hardening: full checkpoint persistence with lesson-version and level identity, hydration-before-write/session restoration, serialized resume writes, read-only completion isolation, strict learning-evidence metadata/sequence handling, historical migration compatibility and fail-closed language backfill. Report: `docs/STUWY_F08_ACCEPTANCE_REPORT.md`.
- Read-only hosted audit of Supabase project `sibprjxhbxahouejygeu` found `ACTIVE_HEALTHY`, no live `learning_interaction_events` relation, no F.05/F.06/F.07 prepared migrations applied, no `topic_lesson_versions.language`, and no F.07 checkpoint columns. Counts observed: 34 lesson versions (31 draft, 3 published), 30 objective-mastery rows, 3 legacy video-progress rows, no lesson sessions or curriculum task attempts; no duplicate active drafts or lesson progress groups returned. Existing advisor warnings were recorded and not modified. The 31 historical drafts require owner-reviewed language backfill before F.05 can apply. Local isolated PostgreSQL replay could not run because Docker is unavailable and the local endpoint is sandbox-restricted. No hosted DDL/data write occurred.
- Local evidence after the hardening: TypeScript PASS; full Vitest PASS; focused F.06/F.07 tests 17/17 PASS; production build PASS; `git diff --check` PASS. Repository-wide lint remains a baseline failure (1,068 existing errors); changed player files retain pre-existing `no-explicit-any` diagnostics. Browser QA passed the existing provider-free read-only teacher preview at 320, 375, 390, 447 and 1280px with no Supabase writes. Signed-in two-student/teacher acceptance is not claimed because authorized staging identities and migration approval were not supplied.
- Hosted exact-SHA state: `stuwy` Vercel deployment [READY](https://stuwy-cldqjbp55-stuwy.vercel.app) for `4c96ae04c84c0316ea67162a663bb176155e65d9`; companion `tutorly-navi` deployment [BUILDING](https://tutorly-navi-izqpqy9dd-stuwy.vercel.app). Combined status currently reports both Vercel contexts pending and the GitHub workflow connector exposes no run for the push SHA; no hosted CI PASS is claimed. The hosted `recommendations` Edge Function remains active at version 105 and has not been updated.
- Status: **F.08 ACTIVATION READY — OWNER AUTHORIZATION REQUIRED**. Authorization must be limited to staging snapshot/reviewed language backfill, F.05→F.06→F.07 migration replay, repository-matched recommendations deployment, two isolated student identities plus one teacher identity, staging-only flags after acceptance, and manual evidence review. Production writes/deployments, protected merges, automatic approval and paid AI calls remain excluded. Do not start Stuwy F.04B or any new automation phase from this ledger entry; F.04B is already delivered and the next live action is separately authorized staging acceptance.


### 2026-11-29 — LEDGER-037 F.08 management verification and staging activation gate
- Verified integration head 4c96ae04c84c0316ea67162a663bb176155e65d9, 8 changed files, acceptance report, exact push CI run 46298162726 completed success (unit/build 141456775903, browser 141456776066), artifact 15325305785 exact SHA, both Vercel combined checks successful. Local tests and screenshot images not independently rerun/inspected. Reported staging audit inventory not independently queried by manager.
- F08 technical candidate ready for bounded owner approval, not live acceptance or migration readiness proof. Isolated PostgreSQL replay unavailable; require successful replay and verified restorable snapshot before remote migration. Verify project is genuinely staging-only (including shared production clients/functions) and preview config; do not infer isolation from project ref. Reconcile language backfill for all existing versions as required by actual migration, preserve content/history, no blanket French assumption. Review precise before/after mapping; unresolved rows block application. Test flags in scoped staging acceptance environment before broader activation; no circular requirement that disabled feature pass live tests. Explicit manual pedagogical approval remains separate from technical approval and publication.
- Recommend one scoped owner authorization for staging snapshot, verified non-destructive language metadata backfill, three reviewed migrations, repository-matched recommendations function, isolated test identities and temporary staging-only flags for signed-in acceptance; stop if any prerequisite fails or unexpected scope/data impact. No authorization inferred from report; no remote changes by manager. No production, protected merges, paid AI or orchestrator. After F08 live acceptance proceed to G then H.


### 2026-11-29 — LEDGER-038 F.08 activation verification blocker
- Owner authorization was received, but the first safety gate did not pass. Supabase project `sibprjxhbxahouejygeu` is `ACTIVE_HEALTHY` and named `StudyWiz`, yet it is the default active project rather than an explicitly staging-labelled project. It hosts broad active functions including `ai-chat`, `run-sql`, `generate-lesson-content`, `student-progress`, `teacher-classes` and `recommendations`; the Vercel `stuwy` project has database environment variables targeted at `production`. The project boundary is therefore not proven staging-only. The Supabase organization is on the Free plan, and the available tools expose no restorable hosted backup/snapshot operation. No hosted data, schema, flag or function write was issued.
- Local PostgreSQL blocker resolved without touching Supabase: installed PostgreSQL 15.20, replayed F.05/F.06/F.07 in a disposable `/private/tmp` cluster, demonstrated F.05 rejection of an unreviewed historical language value, applied an explicit local-only language backfill, then applied F.05/F.06/F.07 successfully. All three migrations reran idempotently; F.05 language/approval index, F.06 evidence indexes/policies and F.07 progress indexes were verified. A restorable custom-format local dump was created at `/private/tmp/stuwy-f08-local.backup` and the temporary server was stopped.
- Exact blocker: before any hosted language backfill, migration, Edge Function deployment, flag activation or signed-in acceptance, the owner must provide a separately identified staging Supabase project (or unambiguous proof that this project cannot serve production), and a restorable hosted backup method/credential. Isolated test accounts also remain unavailable. Status: **F.08 BLOCKED — STAGING BOUNDARY AND RESTORABLE HOSTED BACKUP NOT PROVEN**. No migration rollback was needed because no remote mutation occurred.


### 2026-11-29 — LEDGER-039 F.08 owner environment decision and backup credential blocker
- Owner confirmed that `StudyWiz` (`sibprjxhbxahouejygeu`) is authorized as the pre-launch development and acceptance environment, with no active customers, and instructed that no second Supabase project be created. The environment decision is recorded; it does not substitute for a restorable backup.
- Read-only inventory confirmed 34 `topic_lesson_versions` rows: 31 drafts and 3 published. A deterministic `md5(lesson_content::text)` was captured for every row before any proposed metadata change. The live table still has no language column, so no historical language backfill was issued and no lesson content was modified.
- Local migration replay was already completed and migration files are unchanged; it was not repeated. The local PostgreSQL 15.20 test server is stopped. The existing local custom-format restore artifact remains `/private/tmp/stuwy-f08-local.backup`.
- The Supabase CLI supports `supabase db dump --db-url`/`--password`, but no database password or secure credential file is configured in the environment. Docker is unavailable, and the connected tools expose no hosted backup/snapshot export. The required next step is owner-side secure credential setup for `pg_dump`; no password should be pasted into chat. No hosted schema/data/function/flag/account write occurred.
- Status: **F.08 BLOCKED — RESTORABLE HOSTED BACKUP CREDENTIAL NOT CONFIGURED**. After secure setup, create and restore the hosted dump locally, then perform the already-tested migration/backfill/deployment/acceptance sequence. 
