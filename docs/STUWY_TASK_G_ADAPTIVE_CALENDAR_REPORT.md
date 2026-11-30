# STUWY Task G — Adaptive learning calendar and exam preparation

Status: COMPLETE — adaptive calendar corrections and authorized StudyWiz staging persistence are active and cross-device/RLS verified.

## Delivered

- Reused the existing `/calendar`, Learn navigation, curriculum subjects/topics, lesson player, practice routes, mastery records, learning evidence and published-content workflow.
- Assessment registration now uses actual curriculum subjects and selectable topic IDs, filtered by learner country, grade and curriculum.
- Resources are accepted only when published lesson versions or genuinely available video/quiz/practice content exists. Missing content produces an honest fallback instead of an invented link.
- Preparation plans use actual mastery and learning evidence, prioritize unresolved difficulties and prerequisites, distinguish assisted/independent/transfer outcomes, and give distinct links for lesson, practice, video and quiz work.
- Missed work remains in history and is rescheduled. Date changes preserve completed and missed history. A single total daily workload limit is enforced across all assessments.
- Local calendar dates are calculated from local calendar components, and the UI renders a genuine seven-day window.
- Added account-scoped Supabase synchronization code with local fallback and a minimal idempotent migration at `supabase/migrations/20261201100000_adaptive_learning_calendar.sql`. The migration has RLS, owner policies, task uniqueness, assessment uniqueness, bounded workload values and replay-safe DDL.
- Before hosted application, verified actual UUID types for subjects, topics, auth/public users and family profile links. Added and verified a composite `(student_id, assessment_id)` foreign key so a task cannot reference another student’s assessment.

## Verification

- Focused calendar tests: 4/4 pass.
- TypeScript: pass.
- Production build: pass.
- Focused ESLint for changed calendar files: pass.
- `git diff --check`: pass.
- Migration replay: pass twice against the isolated PostgreSQL 15 restore; the assessment, task and preference tables and `student_calendar_tasks.title` were verified.
- StudyWiz staging migration applied successfully after the ownership-constraint correction. All three tables have RLS enabled; owner policies require `student_id = auth.uid()`; the composite ownership foreign key is present.
- Cross-device staging test passed with existing F.08 accounts: Student A’s second authenticated client read one assessment and one task; Student B read zero rows for both. Temporary acceptance rows were removed and verified absent.
- Existing F.08 accounts, backup, staging infrastructure and published lessons were reused; no account recreation or F.08 activation was repeated.
- The supplied hosted Actions run `46447203766` was independently verified by the owner as PASS for the preceding verified Task G head. Final exact-head CI must be checked after this correction commit is pushed.

## Browser limitation

The local Chromium runner was blocked by macOS `MachPortRendezvousServer` permission denial. The supported shared browser host was unavailable, and native Chrome opening failed with a macOS ScreenCaptureKit stream error. No new visual screenshots could be produced in this environment; existing Task G signed-in smoke evidence remains preserved.

No production deployment, protected merge, paid AI call, lesson deletion, account mutation or F.08 infrastructure repeat was performed.
