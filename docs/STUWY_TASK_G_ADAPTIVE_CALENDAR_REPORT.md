# STUWY Task G — Adaptive learning calendar and exam preparation

Status: PARTIAL — the provider-free adaptive calendar corrections are implemented and locally verified; hosted durable persistence remains pending one explicit staging migration authorization.

## Delivered

- Reused the existing `/calendar`, Learn navigation, curriculum subjects/topics, lesson player, practice routes, mastery records, learning evidence and published-content workflow.
- Assessment registration now uses actual curriculum subjects and selectable topic IDs, filtered by learner country, grade and curriculum.
- Resources are accepted only when published lesson versions or genuinely available video/quiz/practice content exists. Missing content produces an honest fallback instead of an invented link.
- Preparation plans use actual mastery and learning evidence, prioritize unresolved difficulties and prerequisites, distinguish assisted/independent/transfer outcomes, and give distinct links for lesson, practice, video and quiz work.
- Missed work remains in history and is rescheduled. Date changes preserve completed and missed history. A single total daily workload limit is enforced across all assessments.
- Local calendar dates are calculated from local calendar components, and the UI renders a genuine seven-day window.
- Added account-scoped Supabase synchronization code with local fallback and a minimal idempotent migration at `supabase/migrations/20261201100000_adaptive_learning_calendar.sql`. The migration has RLS, owner policies, task uniqueness, assessment uniqueness, bounded workload values and replay-safe DDL.

## Verification

- Focused calendar tests: 4/4 pass.
- TypeScript: pass.
- Production build: pass.
- Focused ESLint for changed calendar files: pass.
- `git diff --check`: pass.
- Migration replay: pass twice against the isolated PostgreSQL 15 restore; the assessment, task and preference tables and `student_calendar_tasks.title` were verified. No hosted migration was applied.
- Existing F.08 accounts, backup, staging infrastructure and published lessons were reused; no account recreation or F.08 activation was repeated.
- The supplied hosted Actions run `46447203766` was independently verified by the owner as PASS for the preceding verified Task G head. Final exact-head CI must be checked after this correction commit is pushed.

## Remaining gate

Cross-device synchronization and durable calendar history cannot be acceptance-tested until the prepared migration is applied to StudyWiz staging. This is the only hosted schema change in this task and is intentionally not applied yet.

The local browser runner could not launch Chromium because the macOS sandbox denied `MachPortRendezvousServer` startup; it produced no new screenshots. Existing Task G signed-in smoke evidence remains available at the earlier recorded widths. No production deployment, protected merge, paid AI call, lesson deletion, account mutation or orchestrator work was performed.
