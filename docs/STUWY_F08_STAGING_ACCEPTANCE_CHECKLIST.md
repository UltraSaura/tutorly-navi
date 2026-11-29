# STUWY F.08 — Consolidated staging acceptance checklist

This checklist is prepared by F.07 and is not a production-release approval.

## Database and security

- [ ] Review historical `learning_interaction_events` definitions and replay the F.06 migration in isolated PostgreSQL.
- [ ] Reconcile duplicate `user_learning_progress` groups, then test the F.07 partial unique indexes.
- [ ] Verify RLS for evidence, progress, lesson sessions and mastery with two student accounts and a teacher/guardian account.
- [ ] Confirm no client evidence is used as authoritative grading.
- [ ] Confirm F.06 and F.07 feature flags remain disabled until migration and signed-in verification pass.

## Teacher workflow

- [ ] Import valid and invalid lessons through the existing staging workflow.
- [ ] Verify topic, language and objective binding, stale edits, duplicate drafts and human pedagogical approval.
- [ ] Confirm read-only preview cannot write progress, XP, mastery or evidence.
- [ ] Confirm server-side approval remains required before publication.

## Student workflow

- [ ] Start a published lesson and verify exact lesson-version identity is carried into the player.
- [ ] Refresh, navigate away, sign out/in, and resume the same level, block, activity and pending state.
- [ ] Switch accounts and confirm no checkpoint, evidence or recommendation crosses the account boundary.
- [ ] Simulate network interruption, retry and reconciliation; verify no event or completion duplicates.
- [ ] Verify assisted, independent, transfer and historical-incorrect states separately.
- [ ] Verify recommendations fall back safely when evidence is disabled/unavailable.
- [ ] Exercise all seven interactive activity types.

## Responsive and hosted evidence

- [ ] Browser QA at 320, 375, 390, 447 and 1280px.
- [ ] TypeScript, focused lint, full regression and production build.
- [ ] Exact-SHA hosted CI and non-production preview.
- [ ] Inspect screenshots/artifacts rather than relying only on generated metadata.

## Release gates

- [ ] No paid AI API call.
- [ ] No live migration or production deployment without separate authorization.
- [ ] No protected branch merge.
- [ ] No TwoCards or CompactMathStepper modification.
