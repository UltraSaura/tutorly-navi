# STUWY F.08 — Consolidated staging activation report

Status: PARTIAL — staging is activated, but signed-in acceptance is blocked by authentication test-account access.

## Verified

- Owner-authorized StudyWiz project: `sibprjxhbxahouejygeu`.
- Existing backup, restore verification, language metadata backfill, and F.05/F.06/F.07 activation remain valid and were not repeated.
- Recommendations Edge Function remains active at version 106 with JWT verification.
- `adaptive_teaching_recommendations_enabled` is enabled.
- Preview-only `VITE_ENABLE_LEARNING_EVIDENCE=true` remains configured for the integration branch.
- Hosted GitHub Actions run `46421146142` was independently verified successful; both Vercel status checks are successful.
- Corrected teacher-registration migration was locally tested against the isolated PostgreSQL restore, applied to StudyWiz, and pushed as `4ecb56fb`.

## Account workflow evidence

- The existing `create-student-account` workflow created two new isolated users with `user_type=student`, French curriculum country `fr`, level `cm2`, and child profiles. Their IDs are recorded only in secure execution evidence, not in this report.
- The existing teacher registration path initially exposed a real database defect: `users_user_type_check` omitted `teacher` despite existing teacher profile/role triggers. The constraint was corrected narrowly to include `teacher`.
- After the fix, teacher creation could not complete because Supabase Auth returned an email-rate-limit response. No additional student accounts were created, no existing user was modified, and no credentials were exposed.

## Exact remaining blocker

The two newly created student passwords were generated in-memory during the first registration call and were not persisted in a secure credential store, so signed-in student acceptance cannot safely be performed now. The authorized scope already contains the maximum three accounts; creating replacements would exceed it. Teacher creation is additionally blocked by the current Supabase Auth email rate limit. The available connector has no auth-admin password reset or secure account listing operation.

Consequently, signed-in teacher/student browser acceptance, evidence writes, resume recovery, recommendation display, and screenshots cannot be honestly claimed. No RLS bypass, direct role-table write, existing-user mutation, production deployment, protected merge, lesson deletion, automatic approval, or paid AI call occurred.

## Classification

**F.08 PARTIAL** — staging configuration and migration defect correction completed; final signed-in acceptance remains blocked by secure credential recovery/account creation limits.
