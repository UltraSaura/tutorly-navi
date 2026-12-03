# Stuwy Teacher Portal — Delivery Plan and Status

**Repository:** `UltraSaura/tutorly-navi`  
**Working branch:** `teacher`  
**Current baseline:** `7a7c699715e49ec7f364c59612b82ce424c24899`  
**Last updated:** 3 December 2026

This document is the working checklist for finishing the teacher portal in small, reviewable steps. Update the status and evidence here whenever a step is completed. “Implemented” means code is present; it does not mean live acceptance or production release has happened.

## Goal

Give teachers one practical place to organize classes, assign curriculum-aligned work, review student understanding, and decide what to teach next—while students continue using Stuwy’s existing learning experience.

## Status at a glance

| Stage | Status | What this means |
|---|---|---|
| A. Classes and enrollment | **Implemented; reported checks passed** | Teacher-owned classes, invitation code/link, rotation/revocation, roster management, student joining, and linked guardian enrollment are present. |
| B. Homework loop | **Implemented; reported checks passed; live acceptance pending** | Draft, preview, publish, attempt, server-side closed-answer grading, teacher review/return/retry, and guardian read-only returned work are present. |
| C. Signed-in Supabase acceptance | **Blocked: test environment not yet available** | The active Supabase project is not confirmed as non-production; creating an isolated Supabase development branch was rejected because branching requires the Pro plan. No migration or test data was applied. |
| D. Course planning | **Planned** | Turn curriculum objectives into an editable course sequence and schedule. |
| E. Homework creation support | **Planned** | Make curriculum-aligned assignment creation faster, starting with existing quiz banks and safe draft generation. |
| F. Communication | **Planned** | Add class announcements and structured teacher–student communication with role-appropriate guardian visibility. |
| G. Learning insights | **Planned** | Convert homework evidence into understandable class/student difficulty signals and suggested next actions. |
| H. Pilot readiness | **Planned** | Accessibility, privacy, operational controls, and a small-teacher pilot before wider rollout. |

## A — Classes and enrollment

**Reported as implemented**

- Teachers create curriculum-validated classes.
- Each class has an invitation code/link that can be rotated or revoked.
- Signed-in students can preview and join a class.
- A guardian can enroll an already-linked child through the family authorization flow.
- Teachers can remove students from their own rosters.
- Dashboard student counts are deduplicated across a teacher’s classes; the hard-coded weekly percentage was removed.

**Reported verification:** 67 focused tests, 26 isolated PostgreSQL authorization/workflow assertions, mocked Chromium flows at 375 px and 1280 px, production build, Edge Function type checks, and diff checks passed. Live signed-in Supabase browser acceptance was not run.

## B — Homework loop

**Reported as implemented**

- Teachers can draft, preview, publish, and archive work for a whole class or selected enrolled students.
- Publishing freezes the question snapshot and recipient list.
- Students complete assigned work through the existing quiz player.
- The server grades single-choice and multi-choice answers against the frozen question snapshot.
- Teachers can review written explanations, save private feedback, return work, and allow another attempt.
- Linked guardians can read returned work.
- The teacher review view derives submission, pending-review, returned, and late counts from stored attempts.

**Reported verification:** 69 focused tests and 55 isolated PostgreSQL assertions (including A), mocked Chromium flows at 375 px and 1280 px, production build, focused lint, adjacent Edge Function type checks, and diff checks passed. Database assertions used synthetic accounts in isolated PostgreSQL. Live signed-in Supabase browser acceptance was not run.

**Known scope limits:** This is the first homework workflow, not a complete assignment platform. The implementation report describes closed-answer grading for single/multi-choice and teacher review for optional written explanations. Do not claim automatic marking of free text, attachments, offline submission, or notifications unless separately implemented and verified.

## C — Next: signed-in acceptance on a Supabase test stack

**Exit goal:** prove the complete class-to-homework cycle works with real authentication, database policies/RPCs, and representative quiz data in a non-production environment.

1. Prepare an isolated/staging Supabase project and apply the additive migration `20261203135901_teacher_homework.sql`. Do not use production for this acceptance run.
2. Create synthetic accounts: teacher, enrolled student, non-enrolled student, linked guardian, and unrelated guardian.
3. Seed representative compatible quiz banks, including single-choice and multi-choice questions, plus a bank the homework flow should reject.
4. Sign in as teacher: create class, invite student, draft and preview homework, publish to all students, then publish another assignment to selected students.
5. Sign in as student: join class, open and submit work, verify correct/incorrect scoring, reject malformed or incomplete submissions, test idempotent retry, late work, and retry only after teacher return when enabled.
6. Sign in as teacher: verify counts, review explanations, save private feedback, return work, and confirm the student can then retry if allowed.
7. Sign in as linked guardian: verify read-only access to returned work; verify no access to active/unreturned work or unrelated children.
8. Verify class ownership boundaries, revoked invitation behavior, roster removal behavior, and that removed students cannot open/submit new work.
9. Record browser screenshots, exact test commands, migration version, environment name (no secrets), pass/fail results, and defects in the dated ledger.

**Acceptance rule:** Any authorization leak, client-side-only answer scoring, wrong recipient, duplicate attempt, or guardian access to unreturned work is a release blocker. Fix and rerun the affected flow before calling C complete.

## D — Course planning

**MVP proposal**

- Select class, subject, and curriculum level.
- Build a course outline from existing curriculum topics/objectives and their prerequisite order.
- Let the teacher reorder, group, hide, or add notes to course sessions.
- Add target dates and lesson duration; show planned versus completed topics.
- Link existing lessons, videos, and quiz banks rather than duplicating content.
- Show a clear “content unavailable” state when no suitable lesson/resource exists.
- Keep the teacher’s plan separate from the canonical curriculum and student content.

**Acceptance checks:** the plan saves/reloads; only the class owner can edit it; topic ordering is stable; absent content is explicit; plan changes do not silently publish student-facing material.

## E — Faster homework creation and generation

**MVP sequence**

1. Improve filters for existing banks by subject, level, objective, and question type.
2. Add reusable assignment templates and duplicate/edit.
3. Add a generation assistant that creates a **draft only**, constrained by the selected curriculum objectives and supported question formats.
4. Validate question structure, answer keys, reading level, duplicates, and unsupported visuals before preview.
5. Require teacher preview/edit/explicit publish; never auto-publish generated work.

**Acceptance checks:** every question maps to an objective; answer keys are tested; unsupported item types are blocked clearly; generated content is visibly marked as a draft; teacher remains in control of publication. Start with deterministic use of existing banks; add paid AI generation only after cost, privacy, and quality are reviewed.

## F — Communication

**MVP proposal**

- Class announcements with scheduled or immediate posting.
- Teacher-to-class and teacher-to-individual messages; student replies only where enabled.
- Read/unread state and in-app notification first.
- Guardian visibility limited to class announcements and their linked child’s relevant updates; no access to private teacher notes.
- Report/block/moderation controls, retention rules, and audit history before opening free-form messaging to children.

**Acceptance checks:** role matrix enforced server-side; recipient scope is explicit; private feedback cannot appear as a message; disabled/restricted accounts cannot message; no external email/SMS sends without an explicit product decision.

## G — Homework feedback and difficulty insights

**MVP proposal**

- Show completion, missing, late, pending-review, returned, and retry-eligible work.
- Group incorrect answers by question/objective to show likely class-wide difficulty.
- Show individual patterns only to the teacher for students in their class.
- Pair every signal with its evidence (number of attempts/submissions) and avoid overconfident labels from small samples.
- Suggest practical next actions: reteach a prerequisite, assign an existing lesson/video, create a short practice set, or follow up with a student.
- Let teachers dismiss or mark a suggestion addressed; do not make automated high-stakes judgments.

**Acceptance checks:** insights can be traced to stored attempts; counts match the underlying records; unanswered/missing work is not misclassified as incorrect; small samples are labeled cautiously.

## H — Pilot readiness and release

- Complete C before inviting real teachers or students.
- Review migration and rollback procedure; verify backups and least-privilege access.
- Check responsive layouts, keyboard use, screen-reader labels, French/English copy, and loading/error/empty states.
- Define audit events for class changes, invitations, publishing, review, return, retry, and communications.
- Pilot with a small number of teachers and synthetic or explicitly consented test accounts; gather teacher feedback before expanding.
- Track time to create/publish an assignment, submission completion, review turnaround, and teacher-reported usefulness.
- Keep deployment and hosted migration as explicit release steps; this plan does not authorize either.

## Working rules

- Keep each milestone small enough to review and verify independently.
- Update this document and the project ledger with status, commit, evidence, known limitations, and next action.
- Separate **implemented**, **locally tested**, **staging accepted**, and **released** states.
- Do not use real student data in test acceptance.
- Do not deploy, apply hosted migrations, merge to `main`, send messages, or incur paid AI calls without the relevant explicit instruction.

## Acceptance attempt update — 3 December 2026

Stage C was started but could not proceed safely:

- The GitHub integration confirms the teacher portal baseline is on `teacher` at `7a7c699715e49ec7f364c59612b82ce424c24899`; the roadmap is committed to that branch.
- The connected Supabase account lists `StudyWiz` (`sibprjxhbxahouejygeu`, active) and `tutorly-prod` (`urskkwizwutodikgznas`, inactive). The intended non-production target is not identified from the available project metadata.
- Read-only migration inventory for `StudyWiz` does not include `20261203135901_teacher_homework`.
- Creating an isolated Supabase development branch from `StudyWiz` was attempted and rejected: branching is supported only on the Pro plan or above.
- The Codex workspace for this session contains no checked-out Git repository, so live app flows cannot be launched here.
- No migration, test account, or test data was applied or created; no production mutation occurred.

**Unblock Stage C:** provide a confirmed non-production Supabase project with the teacher-portal migration already applied (or an isolated staging environment where it can be applied), plus a runnable app checkout and synthetic test accounts. Alternatively, use an eligible Supabase plan to create a disposable development branch; this may incur charges and requires cost review before proceeding.

## Immediate next action

Run Stage C against an isolated/staging Supabase project with synthetic accounts. Before running it, confirm that the correct staging project and test credentials are available in the user’s Codex/local environment; never paste secrets into this document or chat.
