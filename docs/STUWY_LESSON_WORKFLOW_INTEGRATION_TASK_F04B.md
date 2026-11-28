# STUWY Lesson Workflow Integration — F.04B

**Status:** PARTIAL — external draft-import implementation and hosted technical QA are validated; signed-in browser acceptance, live persistence and teacher approval remain outstanding.

## Delivered

- Added `src/services/externalLessonImport.ts` for the provider-free `stuwy.external-lesson.v1` envelope.
- Valid JSON is parsed verbatim, including optional Markdown fences; malformed JSON is rejected with the native parser diagnostic and is never repaired.
- The import validates selected topic ID, country, grade, subject, language, every linked curriculum objective ID, exactly four levels, distinct identifiers/titles, the existing V2.1 contract, pedagogical coverage and the existing seven interactive activity schemas.
- Added a copyable ChatGPT generation brief containing the selected topic and actual linked objective IDs/text. It requires JSON-only output, valid JSON decimal syntax and the supported activity list.
- Extended the existing teacher staging page with language selection, JSON paste/file intake, pre-insert validation and a new-draft-only import action. Imported content goes through `saveDraftVersion`; it never writes `topics.lesson_content` and never approves or publishes.
- Existing filters, draft preview, `LessonV2Player readOnly`, validation and explicit publication controls remain in use. TwoCards and CompactMathStepper were not modified.
- Added six deterministic provider-free tests covering fenced parsing, malformed JSON, valid four-level content, topic/objective binding, duplicate IDs/level count and brief contents.

## Evidence

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS; existing font/chunk warnings only |
| F.04B import tests | 6/6 PASS |
| Existing focused workflow tests | 32/32 PASS |
| Full repository lint | BLOCKED by existing baseline debt: 1,067 errors; no new import-service errors |
| Live database writes | None performed |
| Paid AI API calls | None performed |
| Hosted CI | PASS — [run 46176974492](https://github.com/UltraSaura/tutorly-navi/actions/runs/46176974492), exact head `0496e8de6b1167b3fed074f67a1ceb93ba8e9f77`; `unit-and-build` and `browser` passed |
| Hosted screenshots/report | [artifact 15276371429](https://github.com/UltraSaura/tutorly-navi/actions/runs/46176974492/artifacts/15276371429) |

## Remaining acceptance gates

- No signed-in teacher browser run or live Supabase persistence test was performed during implementation acceptance.
- The current schema has no database-level unique constraint/index for one active draft per topic. The UI performs an immediate duplicate preflight and inserts only new drafts, but concurrent requests can still race. Atomic protection requires a separately authorized migration; no migration was added under the no-live-migration restriction.
- The complete CM2 reference lesson remains the existing non-persistent fixture with placeholder objective IDs; it is suitable for contract QA, not an import-ready curriculum record until a real topic/objective selection is supplied.
- F.04B is therefore not claimed complete until signed-in persistence checks and authorized teacher acceptance are available.
