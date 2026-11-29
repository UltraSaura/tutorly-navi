# STUWY F.08 — Consolidated acceptance report

Status: activation ready — owner authorization required.

## Implementation evidence

The integration worktree contains the F.08 hardening changes for:

- version- and level-bound checkpoint persistence, full checkpoint hydration, serialized writes and read-only preview isolation;
- serialized learning-evidence append/flush, stable sequence/deduplication keys, chronological summaries and strict metadata allowlisting;
- fail-closed historical language handling for lesson versions;
- compatible upgrade of either historical learning-evidence table shape, canonical foreign keys, uniqueness and event-class checks.

The prepared migrations remain unapplied to the hosted project.

## Read-only hosted audit

Project `sibprjxhbxahouejygeu` is `ACTIVE_HEALTHY` in `eu-central-1`, PostgreSQL 15.8.1.105. The hosted migration history does not contain the F.05/F.06/F.07 prepared versions. The current schema has no `learning_interaction_events` relation, no `topic_lesson_versions.language`, and no F.07 checkpoint columns. Existing data includes 34 lesson versions (31 draft, 3 published), 30 objective-mastery rows, 3 legacy video-progress rows, and no lesson sessions or curriculum task attempts. No duplicate active lesson drafts or lesson progress groups were returned by the read-only checks. Existing security/performance advisor warnings were recorded but not modified.

The 31 historical drafts require an owner-reviewed language backfill before the F.05 migration can proceed; the migration now fails closed instead of silently assigning `fr`. Local isolated replay was attempted with Supabase CLI 2.48.3 but cannot run because Docker is unavailable and the local database endpoint is not permitted. No hosted DDL or data write was issued.

The hosted `recommendations` Edge Function is active (version 105), but the repository’s F.07 function changes have not been deployed. Deployment is part of the owner-authorized staging gate.

## Local verification

- TypeScript: pass.
- Focused F.06/F.07 tests: 17/17 pass.
- Full Vitest regression: pass (the existing suite completed successfully).
- Production build: pass; only existing font/chunk-size and dynamic-import warnings remain.
- Repository lint: baseline failure, 1,068 existing errors across unrelated files. Changed player files also contain pre-existing `no-explicit-any` diagnostics; no new lint-specific defect was introduced by the F.08 edits.
- Existing provider-free teacher-preview/browser coverage remains read-only. Signed-in two-student/teacher acceptance has not been claimed because authorized staging identities and migration approval were not provided.

## Staging activation sequence

1. Take an isolated staging backup/snapshot and perform the owner-reviewed language backfill for the 31 drafts.
2. Replay F.05, then F.06, then F.07 in an isolated PostgreSQL copy; run Supabase security/performance advisors and the duplicate/RLS checks.
3. Deploy the repository-matched `recommendations` function and keep evidence/progression flags disabled until signed-in verification passes.
4. Use two isolated student identities and one authorized teacher identity to execute the teacher import/review/preview flow and the student resume/evidence/recommendation flow at 320, 375, 390, 447 and 1280px.
5. Capture exact-SHA CI, preview, screenshots and database/RLS evidence. Only then enable the staging flags and approve publication manually.

Rollback is a stop-before-next-migration gate plus restoration from the staging snapshot; no destructive down migration is proposed. Any remote migration, Edge Function deployment, flag change or publication requires explicit owner authorization.

## Owner authorization request

Authorize only the following bounded staging actions: an isolated snapshot and reviewed backfill for the 31 draft languages; application of the three prepared migrations in order; deployment of the repository-matched `recommendations` function; creation/use of two test student identities and one teacher identity; staging-only flag changes after verification; and manual review of the resulting evidence. Production writes, production deployment, protected merges, automatic approval and paid AI API calls remain excluded.
