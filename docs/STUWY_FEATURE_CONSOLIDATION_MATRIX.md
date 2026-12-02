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
| Stuwy Explain / tutor sessions | `feature/stuwy-explain-v2`, `integration/stuwy-explain-v2`, `feature/explanation-v2-interactive-math` | Corrected in R03.10 | Homework explanations now use the practice-configured original tutor state machine: validated answers, targeted feedback, progressive hints, demonstrations, session persistence and canonical similar examples. Standalone Explain remains preserved; production homework uses the same Mon professeur/Animation surface. |
| Unified Explain authored content | `integration/stuwy-interactive-lessons` / `/dev/stuwy-explain-unified` | Local prototype demonstrated | A validated ChatGPT-authored `33 × 4` fixture drives the existing continuous board event-by-event; no new renderer or AI/database call. Hosted pedagogical example library is not activated (required tables absent); Tutor delivery is out of scope and remains unaccepted. |
| Teacher vs internal lesson review | `feature/guided-practice-lessons` commit `a57846c3`, active integration | Recovered in R02 | The original read-only share route `/teacher-review/drafts` is restored with subject/level/search filters and the canonical `LessonV2Player`; the Admin entry points to the exact route. The separate restricted Admin staging workflow remains intact. |
| Homework submission/explanation | `parent`, `feature/explanation-v2-interactive-math` | Already integrated | Existing homework submission and actual-problem explanation path are preserved; no fixed unrelated arithmetic prompt is used in the homework flow. |
| Parent/family management | `parent`, `fix/parent-child-react-crash` | Already integrated | Existing family context, child switching and account isolation are preserved. |
| Student Home/navigation | `integration/stuwy-interactive-lessons` and accepted F/G work | Already integrated | Existing role-aware navigation and learner context remain the single navigation system. |
| Curriculum-aware practice | `learning`, `integration/stuwy-interactive-lessons` | Corrected in R01.02/R01.03 | Practice subjects are sourced from configured curriculum subjects and empty destinations are hidden; grade/objective-specific catalogue eligibility needs live-data browser evidence. |
| Localization | Existing `src/locales/*/interface.json` | Corrected in R01.05 | New subject-first labels and reviewer navigation labels are present in French and English; older feature copy still has technical-language debt. |

## Individual activity-level inventory

| Activity | Source branch / implementation | Status | Evidence and preserved boundary |
|---|---|---|---|
| Guided word problem | `feature/guided-practice-lessons` / existing lesson player | Integrated | Payload validation and learner-scoped catalogue checks are covered by the guided-practice tests; uses existing evidence/progression hooks. |
| Equal groups | `feature/guided-practice-lessons` / existing lesson player | Integrated | Supported interactive payload remains in the shared player; no replacement component introduced. |
| Colour grid | `feature/guided-practice-lessons` / existing lesson player | Integrated | Supported visual payload remains available through the catalogue validator and shared player. |
| Arithmetic quiz bank | Active integration / quiz overlay | Corrected | Requires exact learner level, objective-linked topic and valid question payload; missing metadata is not universal eligibility. |
| Coordinate exercise | Active integration / shared interactive player | Integrated | Existing coordinate payload and feedback remain in the canonical player. |
| Number-line exercise | Active integration / canonical number-line components | Integrated | Existing number-line routes/components are preserved; no duplicate number-line player was added. |
| Flashcards | `feature/guided-practice-lessons` | Corrected in R01 | Grade-driven deterministic deck, learner-scoped resume and localized interface; no fixed deck across learners. |
| Mental calculation race | `feature/guided-practice-lessons` | Corrected in R01 | Operations and digit bounds derive from the active school level; curriculum availability is required; localized interface preserves hints/review. |
| Stuwy Explain standalone session | `feature/stuwy-explain-v2` | Dev-only | Kept for development verification; production entry remains the actual homework correction workflow. |
| Homework correction explanation | `feature/explanation-v2-interactive-math` / `ChatInterface` | Corrected in R03.10 | Submitted problem, answer and error context flow into the practice-configured original tutor engine; wrong responses stay on the question, hints and demonstrations are progressive, and completion returns to the original homework. No fixed subtraction demo is used for homework. |
| Teacher lesson review | `feature/guided-practice-lessons` commit `a57846c3` | Recovered; hosted share infrastructure verified | Read-only four-level review, illustrations and interactive activities use `LessonV2Player readOnly`; the hosted `get_teacher_review_drafts(text)` RPC and expiring/revocable token table are present. A fresh scoped token was created for the teacher; its bearer value is not recorded here. |
