# Stuwy Explain V2.0 — Product Standard

Status: **Reference baseline — product-owner approval required before any future design change**

This document freezes the original Stuwy Explain experience. It is the product reference for the Tutor homework explanation workflow. It is not permission to introduce another explanation interface.

## Reference implementation

The reference was recovered from:

- `origin/feature/stuwy-explain-v2`, reference branch tip `cec2b07`
- `origin/integration/stuwy-explain-v2`, original integration line
- Original implementation: `src/features/explanations/InteractiveStudentSession.tsx`
- Original state machine: `src/features/explanations/interactiveTutorSession.ts`
- Original correction and visuals: `pedagogicalCorrection.ts`, `SubtractionVisualGuide.tsx`, `subtractionVisualModel.ts`
- Original persistence: `studentSessionPersistence.ts`
- Original animation route: `TwoCards → CompactMathStepper → MathExplanationReader`

Historical acceptance evidence is retained on the reference branch:

- `docs/qa/T11.17-release-readiness.md`
- `docs/stuwy-explain-v2/T1112_ACCEPTANCE.md`
- `docs/stuwy-explain-v2/TEST_RESULTS.md`
- `docs/stuwy-explain-v2/ARCHITECTURE_DECISION_RECORD.md`

Reference screenshot sets are immutable evidence under `origin/feature/stuwy-explain-v2`:

- `artifacts/stuwy-explain-v2/baseline/` — addition, subtraction, multiplication and division at desktop/mobile settled states
- `artifacts/stuwy-explain-v2/hotfix/` — correction, hints, remediation, demonstration, transfer and completion states
- `docs/qa/artifacts/t11.15/` — original Animation tab, progression, persistence, completion and viewport evidence

## Interface contract

The student surface is one stable card with:

1. A compact header and progress indicator.
2. Two tabs: **Mon professeur** and **Animation**.
3. Mon professeur showing the current mathematical situation, visual place-value guidance where applicable, the current question, answer field or choices, validation, feedback and hint controls.
4. Animation mounting the existing mathematical renderer with its own narration and playback controls. The parent does not recreate or relabel the animation.
5. Completion evidence and the explicit action to return to the original homework.

The interface must remain age-appropriate, compact, keyboard accessible and usable at the reference mobile and desktop widths. No replacement modal, competing player, generic explanation card or operation-specific redesign is permitted without explicit product-owner approval.

## Teaching methodology

- Teach a different, pedagogically equivalent example; never solve or disclose the original homework answer.
- Ask meaningful intermediate questions tied to the selected example and mathematical method.
- Validate answers before progression. Correct answers may advance immediately; demonstrations are not mandatory when understanding is shown.
- Keep an incorrect answer on the current stage and provide targeted feedback.
- Offer progressive hints without revealing the final answer.
- After repeated difficulty, show the existing correction or demonstration, then return to the same unfinished question.
- Preserve attempts, hints, completed stages, selected mode and answer draft across the session.
- Distinguish assisted work from independent success. Completion is not an automatic mastery claim.

## Mathematical guidance and animation

The existing mathematical component is the source of truth for visual calculations. It must preserve the operation-specific mathematics:

- addition: aligned place values, carries and regrouping;
- subtraction: the selected compensation or borrowing method, with consistent carries/borrows;
- multiplication: aligned operands, multiplier sign, carries, partial products and final sum;
- division: long-division phases, quotient, remainder and brought-down values;
- fractions and other supported concepts: their existing canonical representations.

Animation steps, narration, hints, feedback and checks must all use one canonical similar example. Static text must not be presented as Animation. Unsupported content must receive an honest fallback rather than an unrelated visualization.

## Dynamic content boundary

Parameterization may change only the educational data:

- canonical similar example and operands;
- operation, concept, curriculum, grade and difficulty;
- language;
- relevant questions, expected answers, hints and error feedback;
- the existing compatible mathematical visual component.

The card layout, interaction sequence, progression rules, persistence contract, correction model, mode switching and completion behavior remain the V2.0 standard. The safe deterministic fallback must produce the same contract as normal content and must not become a second teaching methodology.

## Regression protection

Every future explanation change must preserve:

- state-machine tests for correct progression, wrong answers, targeted remediation, hints, demonstrations, persistence and completion;
- tests proving the real `CompactMathStepper`/canonical visual component is mounted;
- provider-free tests for cache hit, provider failure, invalid output, unavailable storage and timeout fallback;
- browser interaction and visual-reference comparisons against the original screenshot sets at 320, 375, 390, 447 and 1280px;
- no browser console or page errors in the accepted scenarios.

CI, TypeScript or a tab-presence assertion alone is not product acceptance. A product-owner review is required for any change to this standard.

## Current integration status

The current integration branch retains the original standalone session and has parameterized the Tutor path with dynamic content, authentication propagation, safe fallback and aligned animation rendering. The final Tutor integration must still be compared directly against the reference screenshots and accepted in an authenticated browser before this standard is considered implemented.

## Owner-approved unified Explain prototype

On 2026-12-01, the product owner approved the phase-1 unified Explain visual design and mathematical layout. This approval freezes the prototype surface: one continuous teacher explanation and mathematical board, synchronized highlights, checkpoints, hints/remediation, playback controls and return to the original homework. The split Mon professeur / Animation tabs must not be reintroduced into this prototype.

The approved prototype now advances from the deterministic multiplication engine event-by-event. Each individual digit calculation and carry is rendered, completed partial products remain visible, multi-digit examples animate their final addition carries, and the teacher copy describes the same engine event as the board. The approved visual layout is unchanged; future changes require explicit owner approval.

This approval applies to the development prototype route `/dev/stuwy-explain-unified` only. It does not authorize replacing the Tutor flow. Tutor integration remains blocked until the completed prototype is accepted through the required signed-in product workflow.

## Natural, curriculum-aware teaching

The owner approved natural, curriculum-aware teaching as the permanent pedagogical standard. The [core teaching prompt](STUWY_CORE_TEACHING_PROMPT.md) governs future teaching content for Unified Explain. The teacher chooses questions and support according to their value for the learner. The mathematical engine owns the calculation and the visual renderer displays its validated state. Unified Explain coordinates narration, animation and interaction.

### Audit and prototype boundaries

- The existing `ai-chat/utils/systemPrompts.ts` selects custom or active admin prompts. `useTwoCardTeaching.ts` contains structured section requirements and its own explanation cache. These are separate from the development route. The existing `interactiveTutorSession` and `pedagogicalCorrection` provide guided progression and remediation for their current consumers.
- The division prototype had inline narration for each event, a generic wrong-answer response and a second hint that stated the answer. The current division policy uses event-specific reasoning, directional feedback, equal-group manipulatives, optional multiplication tables and a deliberate guided demonstration. After a successful check, the learner can continue independently through the remaining board events.
- The prototype reads jurisdiction, level and subject identifiers from the existing curriculum bundle and uses explicit French CM1 and CM2 demonstration profiles. The program reference is [MENE2504620A](https://www.education.gouv.fr/bo/2025/Hebdo16/MENE2504620A). The two-digit divisor is an extension example. Demo success criteria and prerequisites are teaching descriptors. They are distinct from hosted objective records.
- The teaching input keeps country, program, version, grade, language, convention, objective and learner evidence separate. Unknown curriculum context receives general guidance. The demo has no authenticated learner evidence, and its context type can receive age, proficiency, attempts and a stated difficulty when authorized inputs are available through the existing learner services.
- `reusableExampleLibrary` and the existing Edge lookup already match canonical example signatures and teaching metadata and validate reuse against the original homework. The prototype uses authored local content. Event-bound narrative artifacts need a compatibility and review check before they can be stored or read through that library.

The existing student and curriculum sources remain `useLearner`, `useUserCurriculumProfile`, `useStudentCurriculum` and the curriculum bundle. Browser evidence is required for the proposed division pedagogy. Product-owner approval is required before Tutor rollout.

## 2026-12-02 — Event narration and authored-content boundary

- The prototype defect was a type mismatch: narration read `topDigit`, `bottomDigit` and `incoming` from `MultiplicationDigitStep`, whose actual fields are `multiplicandDigit`, `multiplierDigit` and `incomingCarry`. Event-specific narration now uses narrowed operation types and the deterministic engine values. The multiplication board highlights the multiplier digit selected by the active partial-product row.
- A local ChatGPT-authored fixture demonstrates faithful event-bound content for `33 × 4` with country, curriculum, version, level, language, convention and objective metadata. Validation binds every event to the multiplication engine, checks formulas, carry context, question specificity, unresolved placeholders and answer disclosure. Invalid artifacts are rejected; there is no provider or database lookup in this prototype route.
- During this correction, validation found and rejected a fixture sentence that disclosed the carry before the learner answered. The checkpoint copy now explains what a carry means without revealing its value; later events may name the validated carry. The regression test rejects disclosed intermediate answers, written digits and carry values.
- The live project’s administrative prompt inventory was inspected read-only. Active templates include Unified Math Chat Assistant and Grouped Retry Practice Explanation. The latter is the prompt loaded by the grouped homework retry service and passed as `customPrompt`; the Edge `generateSystemMessage` uses a supplied custom prompt before consulting active database templates. The ordinary Tutor two-card path carries `ADAPTIVE_TWOCARD_PROMPT` in source and checks the learner explanation cache before invoking `ai-chat`. Grouped retry checks its exercise cache and then the reusable-example lookup in the Edge path before any eligible provider generation. The prototype does not consume any of these sources or call AI.
- The active hosted AI model/provider catalog contains DeepSeek Chat and OpenAI model entries; user-selected model is sent by the client and the Edge resolves the provider configuration. No secret values were read. The live reusable `pedagogical_example_library` and its generation-claim table are not present, so the externally authored artifact has only been demonstrated as a local fixture and is not activated for hosted reuse. The hosted `ai-chat` function is version 366 (source SHA-256 `8552ec03d6990183b7e9343019dba1db2b9ab3f5851a52ef206b7ccd1da4e140`); no hosted settings or function were changed.
- `STUWY_CORE_TEACHING_PROMPT.md` is a product-authoring standard, not an automatically injected runtime prompt. Curriculum and learner context are supplied through the Tutor request context; the prototype uses its explicit local demonstration metadata.
- Local unit and browser tests verify event narration, exact multiplication digits, carry explanation, checkpoint gating, feedback, hints and multiplier-digit alignment. This does not constitute Tutor acceptance or hosted example-library activation.
