# Stuwy feature consolidation matrix

This matrix records the selective Task H/R01 integration boundary. The
integration branch remains the source of truth; source branches are retained
for traceability and are not merged wholesale.

| Area | Source branch(es) inspected | Integration status | Current boundary and evidence |
|---|---|---|---|
| Lesson player, lesson contract, mastery/evidence | `integration/stuwy-interactive-lessons`, `feature/guided-practice-lessons` | Already integrated | Existing player and progression services are preserved; R01 does not create a second player or mastery engine. |
| Flashcards | Existing integration history (commit `51c3d9f`) | Integrated | Existing flashcard route/catalogue remains available; Practice landing no longer exposes unrelated demo cards. |
| Mental calculation | `feature/mental-calculation-question-types` | Integrated, curriculum-boundary follow-up | Existing mental calculation experience is preserved; subject-first entry is now through Maths. Grade/objective deck eligibility remains a supported-data verification item. |
| Guided practice catalogue | `feature/guided-practice-lessons` | Partially integrated | Existing guided catalogue and evidence hooks remain; Maths subject page now exposes guided exercises and curriculum topics only when available. |
| Stuwy Explain / tutor sessions | `feature/stuwy-explain-v2`, `integration/stuwy-explain-v2`, `feature/explanation-v2-interactive-math` | Partially integrated | Homework explanation already passes the submitted problem, answer, error and learner context to the interactive explanation flow. Standalone Explain entry is dev-only; production Practice no longer advertises a fixed demo. |
| Teacher vs internal lesson review | `integration/stuwy-interactive-lessons` | Corrected in R01.01 | Review remains under `/admin`; a restricted `content_reviewer` role and additive migration are prepared. School Teacher Portal is not exposed as a substitute. |
| Homework submission/explanation | `parent`, `feature/explanation-v2-interactive-math` | Already integrated | Existing homework submission and actual-problem explanation path are preserved; no fixed unrelated arithmetic prompt is used in the homework flow. |
| Parent/family management | `parent`, `fix/parent-child-react-crash` | Already integrated | Existing family context, child switching and account isolation are preserved. |
| Student Home/navigation | `integration/stuwy-interactive-lessons` and accepted F/G work | Already integrated | Existing role-aware navigation and learner context remain the single navigation system. |
| Curriculum-aware practice | `learning`, `integration/stuwy-interactive-lessons` | Corrected in R01.02/R01.03 | Practice subjects are sourced from configured curriculum subjects and empty destinations are hidden; grade/objective-specific catalogue eligibility needs live-data browser evidence. |
| Localization | Existing `src/locales/*/interface.json` | Corrected in R01.05 | New subject-first labels and reviewer navigation labels are present in French and English; older feature copy still has technical-language debt. |
