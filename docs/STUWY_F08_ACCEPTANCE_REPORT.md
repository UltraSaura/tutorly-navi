# STUWY F.08 — Consolidated staging activation report

Status: PARTIAL — staging activated; signed-in acceptance remains blocked by test identities.

## Completed evidence

- Supabase project `sibprjxhbxahouejygeu` (StudyWiz) remains the authorized pre-launch environment; no second project was created.
- Backup created at `/private/tmp/stuwy-f08-live.dump` through the resolving Supabase pooler endpoint. The circular foreign-key message was a normal `pg_dump` warning. The dump was restored successfully into an isolated PostgreSQL 15 database after excluding only Supabase-managed unavailable extensions/schemas (`pgsodium`, `supabase_vault`, `pgjwt`, and `vault`); application data was preserved.
- Local restore verification: 34 lesson versions, 30 objective-mastery rows, 3 progress rows; the known CM2 fractions lesson content hash remained unchanged.
- Historical lesson metadata review found all 34 existing versions consistently French by curriculum country and content markers. A metadata-only backfill set `topic_lesson_versions.language='fr'` for 34 rows; lesson content was not modified.
- F.05, corrected F.06, and F.07 migrations were applied to staging. F.06 was corrected from `uuid` to `text` for `objectives.id` compatibility and replayed successfully against the isolated restored database before hosted application.
- Hosted schema verification: language column, learning evidence event table, objective/lesson references, and progression checkpoint columns are present; 0 learning events and 3 existing progress rows remain.
- Recommendations Edge Function deployed and active at version 106, JWT verification enabled.
- Staging database flag `adaptive_teaching_recommendations_enabled` is enabled.
- Preview-only Vercel variable `VITE_ENABLE_LEARNING_EVIDENCE=true` was created for `integration/stuwy-interactive-lessons`. Preview deployment is building at `https://stuwy-kt93sky7x-stuwy.vercel.app` for commit `ec9ce85c`.
- Corrected migration committed and pushed as `ec9ce85c` to `integration/stuwy-interactive-lessons`.

## Remaining blocker

Signed-in teacher/student acceptance cannot yet be honestly claimed. The staging database contains 24 auth users but no teacher or student role records (only admin, guardian and tester roles), and the available authorized connector has no auth-admin user creation operation. No credentials were exposed or invented. The preview deployment must also reach READY before browser acceptance can be recorded. No production deployment, protected merge, lesson deletion, automatic approval, migration rollback, or paid AI call was performed.

## Advisor result

Health advisories are empty. Existing security/performance advisories remain unchanged and include pre-existing RLS-without-policy, mutable search-path, security-definer exposure, permissive-policy, and duplicate-index findings; they were not altered as unrelated scope.

## Acceptance classification

F.08 PARTIAL: backup, restore verification, metadata backfill, migrations, Edge Function deployment, staging flags, and branch delivery completed. Final signed-in teacher/student workflow, browser screenshots, and exact-SHA hosted CI acceptance remain pending the staging preview becoming ready and authorized isolated identities being available.
