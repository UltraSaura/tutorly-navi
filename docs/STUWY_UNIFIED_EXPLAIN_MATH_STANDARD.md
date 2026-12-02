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

The unified prototype remains phase-1 only and continues to use `33 × 4`; the broader corpus protects the reusable engine before expanding the visual selector.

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

## Phase 2.1 spacing correction

The potence operation is a compact, content-sized mathematical block. The
dividend cells, a fixed separator gap of `0.4rem`, and the right-side divisor /
quotient cells share one grid; the desktop container must not stretch the gap.
The measured separator gap is 19px at the tested font size, approximately
0.48 of a digit cell and within the required 0.3–0.5 range. Longer operands
increase only the required number of cells. Intermediate work rows reuse the
dividend grid, so products, subtractions and brought-down digits remain aligned
with place value.

The outer board allows only genuine content overflow, while the surrounding
prototype columns use `min-width: 0` so narrow layouts do not create page-level
horizontal scrolling. The initial event renders only the operation setup; it
does not reveal future products, quotient digits or remainders.
