# Decision-based guided learning — multiplication reference (2026-12-06)

Ledger entry to copy into `docs/STUWY_PROJECT_LEDGER.md` (that file lives on a branch this workspace cannot reach).

## What changed

The learner now chooses the next mathematical step before calculating it. Decisions are ordinary adaptive
checkpoints (`kind: 'decision'`) built from the validated multiplication engine; there is no second teaching engine.

| Step | Checkpoint target | Kind |
|---|---|---|
| A — where to begin | `decision-start-column` | decision |
| B — units product | `intermediate` | calculation |
| C — what to do with the result | `decision-write-result` | decision |
| D — next operation | `decision-next-step` | decision |
| E — tens product, carry not mentioned | `multiplication-fact` | calculation |
| F — missing operation | `decision-missing-operation` | decision |
| G — product + carry | `carry-sum` | calculation |
| H — place the result | `decision-write-result` | decision |
| I — is it finished / add the lines | `decision-completion` | decision |

## Support levels

- Intensive: every decision on every column.
- Guided (default): the two carry decisions (C/H and F), the first time each is needed; later columns ask for the whole calculation.
- Independent: unchanged — one calculation, support increases after errors.
- Help used on a column (two wrong attempts, two hints, visual help, demonstration) raises support from the next column.
- Lowering support requires evidence of both unaided calculations and procedural decisions; guided support is not removed while an untried required decision kind remains.

## Rules enforced by tests

- Exactly one correct option, no duplicate or equivalent option, three options, deterministic and varying position.
- Nothing displayed before a decision names its correct option; the carry is not mentioned before step F.
- Wrong decision: a question about what to reconsider, never the correct option; the option cannot be chosen twice.
- The board highlights a column or writes digits only after the matching validated checkpoint.

## Learning evidence (no schema change)

| Situation | event_kind | evidence_class | metadata.evidenceFacet |
|---|---|---|---|
| Decision, unaided | `correct_attempt` | `correct` | `procedural_decision` |
| Decision, helped | `assisted_success` | `assisted` | `procedural_decision` |
| Calculation, unaided | `independent_success` | `independent` | `numerical_calculation` |
| Calculation, helped | `assisted_success` | `assisted` | `numerical_calculation` |
| Transfer | `transfer_success` | `transfer` / `assisted` | — |

## Verification

- Vitest: 165 files, 1542 tests PASS (`5a41bcbc`).
- `npx tsc --noEmit -p tsconfig.app.json` and `npm run build`: PASS (`5a41bcbc`).
- `qa/tutor-entry-browser.mjs` (simple/grouped × `4`, `77`, `90`): PASS (`f97bd164`).
- `qa/unified-explain-mobile-browser.mjs` (`320×568`–`1440×900`, feedback/hint/keypad, transfer/return): PASS (`f97bd164`).
- `qa/decision-journey-browser.mjs` (33 checks: `33×4`, `24×13`, `206×14`, `47×3`, `126×5`, `23×3`, `105×4`, `999×9`, `242×46`, `95×11`, `99×99`, `105×20`, `37×33`, viewports, dark mode, keyboard-only, reduced motion, Tutor simple/grouped): PASS (`f97bd164`).

## Not done

- Decisions for other mathematical families (owner review of this multiplication reference first). Partial-product row shifts, addition decisions and final carries are implemented.
- Signed-in learner acceptance and exact protected-preview binding remain pending. Hosted runs 47690485698 and 47692681220 passed unit/build and PostgreSQL but failed Tutor-entry; the local browser results above are agent-reported. The failure trace shows a successful homework-card click, modal suspense fallback, then a full document reload as the lazy lesson graph loads and Vite dependency hashes change. QA-specific cache isolation and explicit dependency-scan entries address this suspected optimizer-triggered reload; exact-SHA hosted verification remains pending.
- TwoCards, CompactMathStepper, authentication, RLS, schemas and stored artifacts were not touched.
