# STUWY Lesson Workflow Integration — F.05

**Status:** PARTIAL — teacher review, draft editing and explicit approval controls are implemented and locally verified; live migration application, signed-in browser acceptance and hosted F.05 CI remain outstanding.

## Delivered

- Added language-aware import validation and strict validation of every nested level objective against the selected topic’s actual linked curriculum objective IDs.
- Added a complete generation brief for direct ChatGPT use. It includes the selected curriculum context, real objective IDs/text, the lesson contract, supported visuals, the seven supported activity types, pedagogy requirements and JSON-only/decimal-point rules.
- Split external import into validate, read-only four-level preview and save-as-new-draft actions. Preview uses the existing `LessonV2Player` with `readOnly` and states that it does not award points or write progress.
- Added teacher review actions for technical validation, draft-only JSON editing, rejection with a required reason and explicit publication confirmation. Validated and published versions are immutable in the editor; publication remains an explicit human action.
- Added status and language filters to the existing staging workflow and preserved the existing topic/country/grade/subject filters.
- Added `docs/fixtures/stuwy-cm2-fractions-import.json`, bound to the real French CM2 topic `b8c901c9-839c-47e1-b416-70d833b7df01` (“Les fractions”) and its actual linked objective IDs.
- Prepared, but did not apply, `supabase/migrations/20261128190000_lesson_version_language_and_atomic_drafts.sql`. It adds language/rejection metadata and a partial unique index for one active (`draft`/`validated`) version per topic/language. The migration fails closed if existing duplicate active rows are found.
- No changes were made to TwoCards or CompactMathStepper. No paid AI API calls, live writes, publication, migration application or deployment were performed.

## Evidence

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS; existing font/chunk warnings only |
| Focused F.05/F.04B tests | PASS — 40/40 across external import, lesson workflow and staging workflow suites |
| Focused ESLint | Existing baseline `no-explicit-any` errors remain in touched legacy files; no TypeScript or build failure |
| `git diff --check` | PASS |
| Real CM2 fixture validation | PASS through `validateExternalLessonImport` |
| Live database writes/migrations | None performed |
| Hosted CI | Not yet run for this F.05 commit |
| Signed-in browser acceptance | Not yet performed |

## Remaining acceptance gates

- The migration must be reviewed and applied separately before database-level duplicate-draft protection is effective. It was intentionally not applied under the no-live-migration restriction.
- A signed-in teacher must exercise JSON paste/upload, preview, edit, reject, validate and explicit publish in the deployed environment. These actions were not simulated or manufactured locally.
- Hosted CI and a deployment preview must be produced from the final pushed commit.
- Full-repository lint remains blocked by pre-existing lint debt; focused lint reports the same legacy `no-explicit-any` pattern in these large existing workflow files and tests.
