# STUWY F.08 — Consolidated staging acceptance report

Status: COMPLETE — staging activation and signed-in acceptance validated.

## Evidence

- StudyWiz project `sibprjxhbxahouejygeu` remained the sole authorized pre-launch environment.
- Previously verified backup, restore, language backfill and F.05/F.06/F.07 migrations were preserved; no unnecessary repetition occurred.
- Recommendations Edge Function is active at version 106 with JWT verification.
- `adaptive_teaching_recommendations_enabled` is enabled.
- Vercel preview variable `VITE_ENABLE_LEARNING_EVIDENCE=true` is branch-scoped to `integration/stuwy-interactive-lessons`; no secret values were read.
- Hosted GitHub Actions run `46421146142` succeeded and both Vercel checks succeeded.
- Current Vercel preview is READY at https://stuwy-jwldqiu8d-stuwy.vercel.app for commit `62f83287a56e6ccc738f20d15bb85a49110cf2dc`.
- The teacher registration constraint defect was corrected narrowly: `users_user_type_check` now includes the already-supported `teacher` type. It was locally tested, applied to StudyWiz, and committed in `4ecb56fb`.
- Three isolated accounts are retained in `/private/tmp/stuwy-f08-test-credentials.json` with mode `600`; credentials were never printed or committed. Teacher role/profile and both French CM2 student profiles/child records were verified.

## Signed-in acceptance

- Teacher: authenticated successfully; teacher profile and teacher dashboard loaded at mobile and desktop widths.
- Student A and Student B: authenticated successfully; profiles loaded with `fr`/`cm2`, recommendations returned HTTP 200, student progress returned HTTP 200, and learning pages displayed “À faire ensuite”.
- Evidence persistence: both students successfully wrote canonical `concept_exposure` and `correct_attempt` events; database verification shows two events and two sessions per student.
- Isolation: Student A could not read Student B’s user record through the authenticated REST path.
- Browser smoke passed locally against the StudyWiz staging backend at 390px and 1280px. Screenshots were captured in `/private/tmp/f08-*.png`.
- One invalid test-only evidence payload was rejected by the canonical validator (`mastery_signal`); the acceptance payload was corrected to the supported `correct` class and passed. No application defect was required.

## Safety

No pre-existing users were modified, no RLS policy was weakened, no direct role-table write was used, no production deployment or protected merge occurred, no lesson content was deleted, no automatic pedagogical approval was performed, and no paid AI API was called. The transient “Failed to fetch AI providers” message observed during one student browser load was an abort from the existing provider-health fetch and did not affect F.08 learning, recommendation, progress, or evidence acceptance.

## Final classification

**F.08 COMPLETE — LIVE STAGING APPLICATION ACCEPTED**
