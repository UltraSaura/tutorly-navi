# STUWY Persistent Learning Evidence — F.06

**Status:** PARTIAL — the evidence contract, player instrumentation, outbox/retry service, adaptive summary and reviewed migration are implemented locally; live migration, enabled-environment persistence and hosted F.06 CI remain outstanding.

## Audit findings

The linked Supabase project currently contains RLS-protected `objective_mastery`, `user_learning_progress`, `lesson_sessions` and `curriculum_task_attempts`. It does **not** currently expose a `learning_interaction_events` table. The repository contains two historical migrations with incompatible definitions for that table, while `learningAnalytics.ts` is feature-flagged off and targets the older `student_id/event_type` shape. F.06 therefore adds one canonical table instead of writing into either conflicting legacy definition.

Existing mastery and progression remain unchanged:

- `LessonV21Path` continues to persist level completion locally and calls the existing `updateMasteryFromTaskResult` path.
- `LessonV2Player` continues to write only the existing lesson-completion progress row and existing analytics events.
- Read-only players return no evidence, mastery, XP or progress writes.

## Evidence contract

The prepared `learning_interaction_events` table stores only structured, non-answer data:

- `concept_exposure`, `demonstration_viewed`, `guided_completion`
- `incorrect_attempt`, `correct_attempt`, `hint_used`
- `assisted_success`, `independent_success`, `answer_disclosed`
- `transfer_success`, `completion_check`

Every event carries an idempotent `event_id`, authenticated `student_id`, `session_id`, sequence number, topic, optional lesson-version/level/block/activity/objective IDs, an evidence class and bounded metadata. Raw answers, prompts, lesson text, names and emails are filtered out.

The shared `LessonV2Player` observes `ActivityProgress.learningEvidence` from all seven existing activity kinds. It records exposure, demonstration, guided, incorrect, hint, assisted, independent, disclosure, transfer and completion evidence without changing activity grading or mastery calculations.

## Persistence and adaptive summary

`src/services/learningEvidence.ts` provides:

- idempotent `upsert` by event ID;
- local-storage outbox retention for network failures;
- retry on `online` and visible-page events;
- session and sequence isolation;
- `getLearningEvidenceSummary()` for F.07, distinguishing exposed, assisted, independent, transfer and reinforcement objectives.

Writes are gated by `VITE_ENABLE_LEARNING_EVIDENCE=true` until the migration is authorized and applied. The current default is off, so this commit cannot create live writes against the absent table.

## Security and migration

`supabase/migrations/20261128223302_persistent_learning_evidence.sql` is prepared but not applied. It enables RLS, permits learners to insert/read only their own rows, permits admins to read evidence, and grants no client update/delete policy. The prepared F.05 migration also now contains explicit pedagogical approval fields and a server-side approval/publication gate; historical lesson-version language remains a reviewed backfill decision and is not inferred automatically.

Supabase security advisors reported existing project-wide multiple-permissive-policy and duplicate-index warnings; no unrelated cleanup was performed.

## Local evidence

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS |
| Focused evidence/player/workflow tests | PASS — 57/57 |
| Seven-activity contract/integration tests | PASS — 20/20 |
| `npm run build` | PASS; existing font/chunk and mixed import warnings only |
| Focused ESLint | New evidence service: 0 errors; existing workflow/player files retain baseline `no-explicit-any` errors/warnings |
| Supabase schema/RLS audit | Completed read-only against project `sibprjxhbxahouejygeu` |
| Local migration lint | Not executable: local Postgres at `127.0.0.1:54322` is not running |
| Live database writes/migrations | None |
| Hosted CI | Not yet run for F.06 |

## Remaining limitations

- The migration must be reviewed and applied separately before enabling the evidence flag.
- A signed-in student session and isolated database test are still required to verify RLS, retry reconciliation and real seven-activity persistence.
- The current evidence integration supplies optional lesson-version/level/objective context; callers that do not yet know a version ID remain attributable to topic/session/block/activity.
- No new mastery percentage or recommendation algorithm was introduced; F.07 owns resume/progression and next-learning recommendations.
