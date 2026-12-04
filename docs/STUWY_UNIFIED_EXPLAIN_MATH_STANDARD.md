# Stuwy Unified Explain — Mathematical Rendering Standard

Status: prototype acceptance standard, 2026-12-01

The unified Explain prototype uses the conventional French school presentation of a posed multiplication: carries directly above the next multiplicand column, multiplicand above multiplier, units aligned with units, result digits or partial products directly below the operation line, and partial products shifted by multiplier place value. The final addition is shown below a second line when the multiplier has more than one digit.

The prototype uses original Stuwy visuals informed by the supplied pedagogical references:

- [digiSchool — multiplier par un nombre à deux chiffres](https://www.digischool.fr/cours/multiplier-par-un-nombre-a-deux-chiffres)
- [Cmath — poser une multiplication](https://www.cmath.fr/CM1/multiplications/cours.php)
- [Récréakidz — multiplication posée à un chiffre](https://www.recreakidz.com/lecons-exercices/fiches-pedagogiques/ce1-ce2/maths-ce1-ce2/calcul-ce1-ce2/multiplication-ce1-ce2/multiplication-posee-a-un-chiffre-ce2-cm1-cm2/)

## Deterministic state model

`src/utils/unifiedMultiplicationEngine.ts` computes every digit operation without AI or floating-point arithmetic:

```text
intermediate = multiplicandDigit × multiplierDigit + incomingCarry
writtenDigit = intermediate modulo 10
outgoingCarry = floor(intermediate / 10)
carryPosition = multiplicandColumn + 1
resultPosition = multiplicandColumn + multiplierRow
```

Carry positions are kept separate from shifted result positions. Each multiplier digit has its own carry sequence and partial-product row. Consumed carries are marked separately; the final leftmost remainder is written into the partial product rather than left detached above the operation.

## Rendering rules

- Digits occupy grid columns indexed from the units column, never approximate pixel offsets.
- The visual row order is carries, multiplicand, multiplier/operator, operation line, result or partial products, optional final-addition line, and total.
- Carries are smaller than operands and sit above the next multiplicand digit.
- A consumed carry is crossed out and cannot be reused by a later partial-product row.
- Partial products remain visible and are shifted by their multiplier digit's place value.
- The final addition, including its own addition carries, is separate from multiplication carries.
- Leading zeroes are not synthesized; zero is represented only when it is the actual product or partial product.
- The teacher explanation, highlighted column and board state share one prototype phase state.

## Regression corpus

The provider-free engine tests validate intermediate calculations and final products for:

`33 × 4 = 132`, `23 × 4 = 92`, `347 × 6 = 2082`, `242 × 46 = 11132`, `325 × 148 = 48100`, `47 × 36 = 1692`, `205 × 30 = 6150`, `999 × 99 = 98901`, and `123 × 0 = 0`.

The development prototype selector includes the required multiplication regressions, while the embedded Tutor session remains free of development selectors. The engine corpus and browser-rendered board corpus are both listed in the correction section below.

## Phase 2 operation standard

The approved visual shell is shared by multiplication, addition, subtraction and division. The deterministic event timeline is the source of truth for the teacher text, highlighted column, visible digits, carry/borrow state, partial products, quotient and remainder.

- Multiplication preserves each digit calculation and carry, keeps completed partial products visible, and renders final addition carries in the addition columns rather than the multiplication carry row.
- Addition computes right-to-left digit sums and carries.
- Subtraction uses the conventional borrowing method for the selected examples; compensation is not mixed into the same sequence.
- Division computes each long-division partial dividend, quotient digit, product and remainder, omitting only leading quotient zeroes.
- Automatic playback advances between engine events and stops at student checkpoints. Manual pause, replay, previous and next use the same event index.
- A checkpoint event does not reveal its answer or result digit until the student responds correctly.

The phase-2 regression corpus is `33 × 4`, `242 × 46`, `247 + 185`, `758 + 496`, `326 − 157`, `502 − 178`, `84 ÷ 7` and `347 ÷ 6`.

## Phase 2.1 — International division architecture

Division presentation is selected by an explicit, language-independent convention identifier:

`potence` · `anglo_bracket` · `horizontal_equation` · `partial_quotients`

Only `potence` is implemented in the prototype. The renderer is
`src/features/explanations/PotenceDivisionRenderer.tsx`; changing the interface
language must not silently change the mathematical convention.

The potence renderer uses one place-value grid: dividend on the left, divisor
beside the vertical separator, quotient above the work area, and each product,
subtraction and bring-down state below the dividend. It never uses a boxed
calculator presentation or detached result panel. Leading quotient zeroes are
omitted, internal zeroes are retained, and the final remainder is explicit.

For `347 ÷ 6`, the deterministic sequence is: recognise that 3 is smaller than
6; combine 3 and 4 to make 34; checkpoint quotient 5; show 30; subtract to 4;
bring down 7 to make 47; checkpoint quotient 7; show 42; subtract to remainder
5; then complete with `347 = 6 × 57 + 5`. The same engine drives the teacher
text, highlighted state, checkpoint answer and board geometry.

The provider-free division corpus is:

`84 ÷ 7 = 12`, `347 ÷ 6 = 57 r5`, `125 ÷ 5 = 25`, `1005 ÷ 5 = 201`,
`804 ÷ 4 = 201`, `1256 ÷ 12 = 104 r8`, `5 ÷ 8 = 0 r5`, and `0 ÷ 7 = 0`.

Division by zero is rejected deterministically. Browser acceptance must verify
the potence separator, quotient alignment, intermediate product and remainder
geometry at 1440/1280px and 447/390/375px, with no horizontal scrolling or
answer leakage at checkpoints. No database, Tutor workflow, AI provider or
production deployment is involved in this prototype phase.

## Potence digit alignment

The centered operation has three explicit tracks. The left track has a small
subtraction-sign gutter and one cell per original dividend digit. The vertical
rule starts at the end of that track and spans the divisor and quotient rows.
The right track reserves the greater of the divisor and full quotient digit
counts. The horizontal rule meets the right edge of the vertical rule and
extends across the right track. Each visible quotient digit stays in its cell
as later digits appear.

Work rows share the dividend's cell widths and origin. Each partial dividend,
product and remainder ends in the original dividend column for its engine
step. Bring-down markers use the column of the source digit. Step highlighting
adds no padding or shift. Digits use tabular widths and the cell size can shrink
with the board's available inline space. The operation retains its width and
separator position while the explanation advances.

Browser regression covers 84 ÷ 7, 347 ÷ 6, 1256 ÷ 12, 1005 ÷ 5, 804 ÷ 4 and
12345 ÷ 123 at 1440, 1280, 447, 390 and 375px. Inspect initial, intermediate and
completed frames for rule contact, place-value alignment, digit fit and
horizontal overflow. Verify that unrevealed quotient digits stay out of the
rendered board.

## Continuous handwritten potence

The dividend, connected rules and all written calculations share one grid.
The first product goes immediately below the dividend digits it uses. Each
subtraction line sits above its remainder. The next source digit appears
beside that remainder in its original dividend column. The final remainder
sits under the last subtraction line. A zero remainder gives way to the
brought-down digit when the next partial dividend starts.

The vertical rule spans the entire calculation. The quotient stays below
the divisor and reserves a slot for each digit. Explanatory board notes and
the completion equation sit below the grid. Temporary highlights apply to
digits. The synchronized teacher panel remains the source of guidance.

The browser regression walks every frame of 84 ÷ 7, 347 ÷ 6 and 1256 ÷ 12
at 1440, 1280, 447, 390 and 375px. It verifies continuous rule geometry,
the shared digit tracks, note placement, stable quotient slots and hidden
checkpoint answers.

During a bring-down event with a destination in the work area, the arrow uses
the source digit's column and spans from below the dividend to the receiving
remainder row. The same source digit animates along that column. The overlay
disappears as the timeline advances. With reduced motion, the arrow and
destination remain visible without digit movement. An initial prefix regrouping
has no preceding remainder row and is indicated on the dividend itself.

## Shared multiplication board event alignment

The multiplication engine stores operand digits least-significant-first and
indexes `multiplicandColumn`, `row`, `carryPosition` and `resultPosition` from
zero at the units place. The rendered board uses those positions directly;
the digit arrays must not be reversed again during cell lookup. Each row uses
the same centered grid origin and fixed digit-cell tracks so carry, operand,
partial-product and final-sum cells share place-value centers.

While a calculation event is active, its incoming carry is visible above the
active operand column except when that carry is itself the unanswered
checkpoint. Advancing beyond the event removes a consumed carry before the
next column is rendered. The current outgoing carry is shown
in the next multiplicand column; a final carry beyond the operand is written
as the leading partial-product digit. Carries in the final addition use their
own row. Zero digits remain explicit. An unanswered checkpoint does not show
its intermediate, written digit, outgoing carry or partial-product row.

Provider-free browser acceptance renders the actual shared component for
`23 × 4`, `47 × 3`, `126 × 5`, `23 × 3`, `105 × 4`, `99 × 9`, `999 × 9`,
`24 × 13`, `206 × 14`, `0 × 9` and `242 × 46`. It checks active operand
values and positions, incoming/outgoing and consumed carries, result digits,
partial-product rows, final addition, answer hiding and replay. The embedded
student layout is tested separately at 320, 375, 390, 447 and 1280px for
column alignment, visible interaction controls, clipping, overlap and
horizontal overflow. The three original CM1 artifacts remain unchanged and
unapproved; their exact authored fixture is replayed through this renderer.

## Phase 10C.3B — Adaptive written-multiplication checkpoints

Checkpoint answers are derived from `buildMultiplicationEngine`; the authored teaching artifact remains unchanged. The generic reusable contract is `AdaptiveTeachingCheckpoint<TTarget, TEventKind>` in `src/features/explanations/multiplicationCheckpointEngine.ts`. It carries a stable identifier, deterministic event reference and index, typed target, expected answer, question, guidance and three progressive hints. The current domain adapter is `buildMultiplicationCheckpoints(engine, mode)`, whose target union covers multiplication facts, incoming carries, intermediate totals, written digits, outgoing carries, place value, partial products, and final column additions. This adapter currently implements multiplication only; other mathematical families are not claimed as supported by it.

The session reads objective mastery through `getObjectiveMasterySnapshot(studentId, topicId, objectiveId)` in `src/lib/mastery.ts`, which uses the existing authenticated Supabase client and RLS. Recent evidence is read via `getLearningEvidenceSummary(studentId, topicId, { objectiveId, since })` in `src/services/learningEvidence.ts`. Missing or unavailable evidence chooses guided support; recent unresolved struggle selects intensive support; independent mode requires mastered objective state at 80% or higher and recent independent or transfer evidence. These choices affect only the current session and are not persisted as a student label.

Evidence is written through existing `recordLearningEvidence`, scoped to the student/topic/objective and current session. Session-prefixed `dedupeKey`s prevent replay or repeated submissions from duplicating evidence. Independent and assisted correct responses, incorrect attempts, hints, requested demonstrations, guided completion, and transfer success use distinct event or evidence classes. Synthetic QA sessions do not write student records. The existing `onRetryOriginal` handoff returns to the submitted homework.

An unanswered checkpoint keeps its deterministic answer, current result digit, and outgoing carry out of the rendered board. When an incoming carry itself is the target, the carry cell, board data attribute, and arithmetic narration conceal it until the student responds. Place-value checkpoints do not state the answer in the active digit's accessibility label. Automatic playback pauses at each pending student checkpoint; replay/back navigation retains completed checkpoint state without duplicate evidence.

Knowledge transfer uses a short deterministic same-width multiplication candidate, rejects the teaching expression, original homework expression, and either matching result, and offers a retry-original action afterward. No candidate means no transfer exercise is shown. This is a fixed deterministic candidate set for the multiplication prototype, not a curriculum-wide exercise catalogue or a mandatory homework gate.
