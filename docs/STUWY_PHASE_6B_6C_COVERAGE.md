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

### Phase 7 source integration update (2026-12-03)

Task E adds a backward-compatible v5 artifact family to the existing shared library. It supports the eight families below; v1–v4 remain supported. Local fixtures are synthetic and are not approved or enabled for learners. Hosted migration and Edge Function activation remain pending explicit activation authorization, and authenticated hosted learner acceptance remains a release requirement.

| Phase 7 family | Deterministic engine | Existing interactive activity | v5 authoring fixture / shared admin lifecycle | Server-side learner lookup source | Hosted acceptance |
| --- | --- | --- | --- | --- | --- |
| Algebra | Exact bounded polynomial engine | Existing algebra tile/activity host | Fixture; existing import, validate, review, approve lifecycle accepts v5 | Implemented, pending migration/Edge deployment | Not run |
| Equations | Exact rational linear equation engine | Existing equation transformation activity | Fixture; shared v5 lifecycle | Implemented, pending activation | Not run |
| Inequalities | Exact rational inequalities with sign reversal | Existing inequality activity | Fixture; shared v5 lifecycle | Implemented, pending activation | Not run |
| Systems | Exact linear system solver/classifier | Existing systems activity | Fixture; shared v5 lifecycle | Implemented, pending activation | Not run |
| Coordinates | Existing coordinate engine | Existing coordinate activity | Fixture; shared v5 lifecycle | Implemented, pending activation | Not run |
| Linear functions | Existing affine engine | Existing table/graph activity | Fixture; shared v5 lifecycle | Implemented, pending activation | Not run |
| Graph fitting | Existing fit engine | Existing fitting activity | Fixture; shared v5 lifecycle | Implemented, pending activation | Not run |
| Quadratic functions | Existing supported exact vertex/root engine | Existing quadratic graph activity | Fixture; shared v5 lifecycle | Implemented, pending activation | Not run |

The v5 student session uses the existing `InteractiveActivityHost`, preserves authored text and remediation, and returns to the original homework. Server lookup resolves the signed-in learner, curriculum edition, grade, linked objective and family compatibility from authoritative records; it returns approved artifacts only and makes no provider calls. If storage is unavailable or no compatible approved artifact exists, learner delivery fails closed. Local browser observation confirmed authored fixture text, activity rendering and targeted incorrect-answer feedback. Mobile browser acceptance and authenticated hosted acceptance remain not run.

## Phase 8 — Interactive geometry source integration (2026-12-04)

The accepted v1–v5 artifact stack remains intact. Geometry is an additive v6 family in the same library, import/approval page, validation dispatch, learner session and Edge Function. It is not a second content library. The source branch `fix/spatial-topic-contract` was inspected as a reference but is older than the accepted integration baseline; no wholesale merge was used. The existing PedagogicalVisual and validated solid-net contract are reused, as are the shared InteractiveActivityHost, learner authorization and Admin approval workflow.

| Family / representative capability | Deterministic engine | Interactive representation | v6 authored artifact fixture | Existing Admin import and approval | SQL guard + cache-only Edge lookup | Authenticated learner acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| Fundamentals: distance, angle, line relation, triangle/quadrilateral classification, circle radius/diameter, construction/proof checks | Implemented for listed task kinds; degenerate configurations return unavailable | Manipulable bounded points with keyboard alternatives; authored prompt, answer check, hints and remediation | CM2 distance fixture | Shared importer/technical validation/human approval; fixtures reference actual catalog objective IDs but use a development-only edition marker rejected by approval validation | Additive v6 dispatch; authoritative learner/topic/objective/current-edition resolution; approved rows only; `providerCalls: 0` | Not run against hosted StudyWiz |
| Measurement: perimeter, polygon/composite area, circle area/circumference | Exact shoelace/rational polygon area; perimeter and circle values use explicit precision/tolerance | Manipulable vertices; circle dimension control; deterministic feedback | 6e rectangle area fixture | Same shared lifecycle | Same v6 family and fail-closed lookup | Not run |
| Spatial: rectangular-prism volume/surface area and cube-net face count | Exact integer formulas and validated face count | Reuses existing PedagogicalVisual solid renderer and `VALID_CUBE_NET`; prism dimensions are adjustable | 6e volume and cube-net fixtures | Same shared lifecycle | Same v6 family and fail-closed lookup | Not run |
| Transformations: axial/central symmetry, translation, quarter-turn rotation, homothety, similarity ratio | Deterministic coordinate transformations; rigid transformations verify distance invariants | Manipulable vertices and accessible arrow controls | 6e axial symmetry fixture | Same shared lifecycle | Same v6 family and fail-closed lookup | Not run |
| Theorems: Pythagoras/converse, Thales/converse, right-triangle trigonometry, coordinate claim checks | Deterministic coordinate/configuration checks; malformed or unsupported configurations fail closed | Manipulable points, explicit claim validation and authored guidance | 4e Pythagoras fixture | Same shared lifecycle | Same v6 family and fail-closed lookup | Not run |

### Phase 8 scope limits and activation boundary

- Fixtures demonstrate one representative task per family, not complete curriculum coverage. The deterministic contract currently supports quarter-turn rotations (not arbitrary-angle rotation), rectangular prisms (not all solid families), and bounded coordinate encodings. Curriculum objective applicability is not asserted from these synthetic fixtures.
- The geometry authoring validator recomputes answers from the activity and enforces exact event references, authored prompt/questions/hints/remediation, objective metadata, teaching method/convention/difficulty matching, and intro answer-leak checks. PostgreSQL adds v6 structural, metadata, mathematical invariant, objective-existence, approval invalidation and privilege checks. No new table or RLS bypass is introduced.
- PostgreSQL independently recalculates the representative stored-task types currently exercised by the v6 specimens (distance, polygon area, perimeter, circle dimensions/measurements, rectangular-prism measures, cube-net face count, axial reflection, and Pythagoras/converse). Other task kinds fail closed at database import until equivalent SQL calculations are added; client-side validation alone cannot make them approvable.
- Edge lookup derives learner context through the existing authorized learner session and validates topic/objective/subject/current official French curriculum edition before reading approved v6 rows. There is no provider/generation fallback on a miss. Original-work protection compares supported canonical constructions and result/invariant signatures; unknown or unsupported homework representations fail closed.
- The development artifacts use actual StudyWiz curriculum objective IDs and their catalog wording, verified with read-only queries. Their edition marker is `DEVELOPMENT-FIXTURE-ONLY`; the v6 database validator rejects that marker, so they cannot be stored/approved as learner artifacts. They are only mounted in the unauthenticated development prototype and are never substituted for a live learner objective.
- Migration `20261204120000_unified_geometry_teaching_artifacts_v6.sql` is additive and intended to replay after v1–v5. Hosted migration and Edge Function activation were not performed. No production deployment or protected merge was performed.
- Phase 8 browser/API acceptance against signed-in hosted learners remains a release requirement. Responsive browser CI exercises the public development prototype only; that is not equivalent to authenticated curriculum acceptance.

### Verification boundary

- Provider-free unit tests: 53 tests across seven focused suites passed (algebra transformations, linear relations, quadratic functions, equation solver, v4 fractions, v3 numbers, and library lifecycle).
- Browser: local Playwright passed at 1280px and 390px, covering existing arithmetic/fraction/numeric flow, algebra transformations, equations/inequalities/systems, live affine table/intersection rendering, quadratic parameter manipulation, checkpoint/hint paths, and horizontal overflow. Screenshots are in `/private/tmp/stuwy-phase7-final`.
- TypeScript, focused lint, production build and `deno check --cached-only supabase/functions/ai-chat/index.ts` passed. Focused lint emitted only existing Fast Refresh warnings.
- Hosted CI has not run for this commit (no workflow run is associated with the pushed commit). Hosted authenticated acceptance is not run; hosted migrations/Edge deployment remain unauthorized.
