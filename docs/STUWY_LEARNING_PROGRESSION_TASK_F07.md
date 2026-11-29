# STUWY F.07 — Student progression, resume and recommendations

## Implementation

F.07 extends the existing lesson player and curriculum paths. It does not replace the existing mastery formula, XP path, seven activity types, or read-only teacher preview.

### Resume contract

- A checkpoint is keyed by authenticated learner, topic, published lesson-version identity, and level.
- The checkpoint stores the sequence position, pending answer, attempt/hint state, prerequisite state, activity progress, mastery answers/results and the logical learning session ID.
- The checkpoint is version-keyed. A changed lesson sequence is never restored into the new sequence.
- Local storage is immediate/offline. Existing `user_learning_progress` is used for cross-device position recovery when the persistence key is available.
- Completion clears the checkpoint before recording completion. The prepared F.07 indexes make concurrent completion writes idempotent at the database boundary.

### Evidence corrections

- Offline event outboxes are isolated by authenticated student.
- Append and flush operations are serialized in-process; thrown network failures and returned database errors both remain queued.
- Stable dedupe IDs are used for logical activity outcomes, and session sequence counters survive reload through local storage.
- Outbox overflow is explicit (`dropped`) and never silently presented as persisted.
- Activity-level objective IDs are supported; level objectives remain the safe fallback when activity attribution is not supplied.
- Evidence summaries distinguish `disabled`, `unavailable`, `empty` and `available`, and distinguish historical incorrect answers from unresolved reinforcement needs.

### Deterministic recommendation rules

1. Resume an unfinished lesson when a valid checkpoint exists.
2. Otherwise prefer a curriculum topic with unresolved objective evidence or in-progress mastery.
3. Otherwise prefer the topic with the greatest number of not-started linked objectives.
4. Break ties by existing curriculum ordering/name.
5. If evidence or the recommendations function is unavailable, use curriculum plus existing objective mastery only; no mastery claim or percentage is invented.

The student Learn page now exposes a Continue card and a concise “À faire ensuite / Recommended next” list. French and English copy are intentionally short and age-neutral; existing mobile navigation remains unchanged.

## Database dependency

`supabase/migrations/20261129131428_f07_progress_resume_constraints.sql` is prepared but not applied. It refuses to proceed when duplicate progress groups exist, then adds one partial unique index for resumable progress and one for lesson completion. This is required for database-level duplicate prevention and must be reviewed and applied through the normal staging gate.

The F.06 evidence migration remains unapplied and the evidence flag remains disabled by default. No live write or migration was performed during F.07 implementation.

## Verification

- TypeScript: PASS.
- Full Vitest: 1,196/1,196 PASS.
- Focused player/evidence regression: 17/17 PASS.
- Focused lint for new F.07 services/hooks/pages: PASS. Existing legacy `LessonV2Player` lint debt remains outside this focused result.
- Production build: PASS; existing font/chunk warnings remain.
- Existing browser QA: PASS at 320, 375, 390, 447 and 1280px; read-only preview attempted no Supabase writes.
- Local PostgreSQL migration lint was attempted but unavailable because Docker/Postgres 54322 is not running in the environment.

## Remaining live acceptance

Apply and replay both prepared migrations against an isolated PostgreSQL database first; reconcile any duplicate progress groups manually. Then verify signed-in refresh/navigation/logout-login resume, account isolation, concurrent completion, evidence retry, objective attribution, student recommendations and production-hosted CI. Do not treat client evidence as authoritative grading.
