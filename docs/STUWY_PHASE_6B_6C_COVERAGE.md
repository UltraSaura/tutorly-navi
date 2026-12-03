# Stuwy Phase 6B–6C: Coverage and Reuse Inventory

Historical Phase 6B–6C inventory is retained below. The dated Phase 6D / Phase 7 re-audit at the end of this file supersedes later-status claims in the historical tables.

## Existing capabilities reused

| Area | Existing implementation | Phase 6 use |
| --- | --- | --- |
| Unified Explain | `UnifiedExplainPrototypePage`, `UnifiedFractionExplainSession`, shared versioned artifact library and `/admin/reusable-examples` | Keeps the same route, presentation frame, import/review page, and v1/v2 artifact compatibility. The Phase 6 numeric session is selected only for decimal or non-arithmetic numeric tasks; integer arithmetic remains on its accepted engine. |
| Decimal arithmetic | `CompactMathStepper`, `decimalMultiplication`, existing answer validation and decimal practice activities | Reuses existing renderer/practice capabilities; exact BigInt rational arithmetic in `unifiedNumberEngine.ts` drives the Phase 6 provider-free preview and artifact math checks. |
| Fractions | `FractionSelectActivity`, `InteractiveActivityHost` (`fraction-bar`), `FractionStrip`, `fractionDemonstrationSteps`, `expectedFractionSteps`, fraction answer/bounds validators | Phase 6A remains the accepted fraction-addition development baseline. No fraction prototype rebuild in this phase. |
| Number line | `GraduatedNumberLineActivity`, number-line utilities and existing number-line objectives | The numeric session can represent a decimal point on a number line; the local fixture corpus does not claim signed-in curriculum activation. |
| Percent and proportion practice | Existing curriculum bundle, practice resources and proportionality objectives | Exact engine operations and one authored percentage and proportionality fixture use the shared v3 artifact contract. |
| Curriculum | `useUserCurriculumProfile`, `useStudentCurriculum`, existing objective/topic links and `ai-chat` learner authorization | v3 carries country, curriculum, version, level, language, objective, method, convention and difficulty; retrieval resolves/validates learner context server-side. |

## Mathematical and delivery coverage

| Capability | Deterministic calculation | Prototype interaction | v3 fixture | Student library delivery |
| --- | --- | --- | --- | --- |
| Decimal place value / reading | Implemented | Shared place-value board and checkpoints | Pending dedicated authored fixture | Pending reviewed backend activation |
| Decimal comparison / ordering | Implemented with exact rational comparison | Parsed comparison preview | Pending dedicated authored fixture | Pending reviewed backend activation |
| Decimal number line | Implemented | Number-line board | Pending dedicated authored fixture | Pending reviewed backend activation |
| Fraction-to-decimal | Implemented; recurring values stay exact as fractions | Equivalent-notation board | Pending dedicated authored fixture | Pending reviewed backend activation |
| Decimal addition / subtraction | Implemented with exact rational arithmetic | Tested decimal addition; shared checkpoint/remediation flow | `12,35 + 2` fixture | Pending reviewed backend activation |
| Decimal multiplication / division | Implemented for exact supported values; division by zero rejected | Shared place-value board | Pending dedicated authored fixture | Pending reviewed backend activation |
| Percent of a quantity | Implemented | Percent bar and answer checkpoint | `25 % de 80` fixture | Pending reviewed backend activation |
| Part-to-percentage | Implemented | Percent bar with withheld numeric label until response | Pending dedicated authored fixture | Pending reviewed backend activation |
| Proportionality / missing value / unit rate | Implemented with exact ratios | Proportionality table and single unit-rate table | `3 → 12 ; 5 → ?` fixture | Pending reviewed backend activation |
| Percentage increase / decrease | Implemented with exact arithmetic; retrieval remains restricted to an applicable objective | Demonstration examples for 10% increase/decrease; final result stays hidden until completion | Pending dedicated authored fixture | Not activated; do not infer applicability from language or grade alone |
| Fraction addition | Phase 6A accepted prototype and v2 validator | Equivalent denominators and addition | Existing Phase 6A fixture | Pending reviewed backend activation |
| Fraction subtraction | Existing standalone exercises may be reused; unified deterministic integration not complete | Pending | Pending | Pending |
| Fraction comparison / ordering | Existing fraction selection and comparison activities may be reused; unified integration not complete | Pending | Pending | Pending |
| Fraction representation / number line | Existing fraction bars/strips and number-line activities are available; unified artifact integration not complete | Pending | Pending | Pending |
| Fraction multiplication / division | Existing objective records exist; unified engine and acceptance are pending | Pending | Pending | Pending |

## Phase 6D / Phase 7 re-audit (2026-12-03)

| Domain | Deterministic math | Unified interactive flow | Authored artifact / admin import | Library-backed learner retrieval | Authenticated acceptance |
| --- | --- | --- | --- | --- | --- |
| Advanced fractions: subtraction, comparison, representation, number line, equivalent forms, mixed/improper conversion, multiplication and division | Implemented with exact integer/rational math; bounded non-negative support; division by zero rejected | Shared fraction strip/number-line session, checkpoint, hints, remediation, playback and retry | v4 fixture exists for subtraction; existing shared import, validation, approval, editing and review UI accepts v4 | v4 client, authenticated learner Edge lookup, authoritative objective resolution, SQL trigger validator and collision checks implemented in source; cache-only, fail-closed | Not run against hosted StudyWiz; no activation/deployment authorized |
| Algebra fundamentals: substitution, simplify/combine like terms, distribute, expand, factor | Implemented with bounded exact polynomial operations and equivalence checks | Existing activity host with visual tiles, mathematical transformation prompts, targeted feedback, hints and demonstration | Demo examples only; advanced authored artifacts are not yet modeled/importable | Not wired; learner-context route deliberately fails closed | Not run |
| Equations / inequalities / systems | Implemented with exact rational linear parsing; parentheses, variable both sides, sign reversal, identity/no-solution and system classification covered | Existing interactive host with checkpoints, hints, targeted feedback and guided transformations | Demo examples only; advanced authored artifacts are not yet modeled/importable | Not wired; learner-context route deliberately fails closed | Not run |
| Coordinates / affine functions / line fitting | Existing deterministic engines retained | Existing coordinate, affine and fit activities retained; affine equation/table/graph synchronization and intersection visualization added | Local demo specimens only | Not wired for the Phase 7 family | Not run |
| Quadratic functions | Vertex-form evaluation and roots for supported values; vertex and root calculations tested | Interactive a/h/k graph manipulation in the shared activity host | Local demo specimen only; no approved external artifact | Not wired for the Phase 7 family | Not run |

### Phase 6D source integration

- Additive migration `20261203182352_unified_advanced_fraction_teaching_artifacts_v4.sql` extends the existing library validation trigger for v4 without replacing v1/v2/v3 validators. It checks canonical expression, operands, exact result/checkpoint, event references, authored metadata/objective, checkpoint answer leakage, and approval invalidation rules.
- `ai-chat` request mode `unifiedAdvancedFractionTeachingArtifactLookup` authenticates via the existing `requireLearner`, resolves learner grade/country/current official curriculum and a uniquely linked fraction objective from authoritative database records, selects only approved compatible v4 rows, and returns `providerCalls: 0`. The client consumes that retrieved artifact in the fraction session. Local fixtures remain disabled in learner context.
- Collision safety rejects the same expression and same-result examples. Missing rows, schema/table errors and incompatible objective/grade/curriculum fail closed.
- v1–v4 and curriculum migrations replayed twice in an isolated local PostgreSQL cluster; RLS/library acceptance and v2/v3/v4 artifact validation SQL passed. No hosted database changes were made.

### Phase 7 source integration limitation

Phase 7 deterministic engines and demo activities are source-integrated, but Task E is **not complete**. The shared external artifact contract, `/admin/reusable-examples` import/validation/approval support, server-side curriculum-bound retrieval and authored-event rendering are not yet extended for algebra, relations, affine/fit, and quadratic families. Those activities are intentionally unavailable when a real learner context is present; development fixtures are not student-approved content. Phase 7 cannot be called development-complete, and geometry work remains paused until this shared artifact pipeline is implemented and tested.

### Verification boundary

- Provider-free unit tests: 53 tests across seven focused suites passed (algebra transformations, linear relations, quadratic functions, equation solver, v4 fractions, v3 numbers, and library lifecycle).
- Browser: local Playwright passed at 1280px and 390px, covering existing arithmetic/fraction/numeric flow, algebra transformations, equations/inequalities/systems, live affine table/intersection rendering, quadratic parameter manipulation, checkpoint/hint paths, and horizontal overflow. Screenshots are in `/private/tmp/stuwy-phase7-final`.
- TypeScript, focused lint, production build and `deno check --cached-only supabase/functions/ai-chat/index.ts` passed. Focused lint emitted only existing Fast Refresh warnings.
- Hosted CI has not run for this commit (no workflow run is associated with the pushed commit). Hosted authenticated acceptance is not run; hosted migrations/Edge deployment remain unauthorized.
