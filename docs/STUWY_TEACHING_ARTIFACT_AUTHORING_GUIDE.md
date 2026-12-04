# Stuwy teaching artifact authoring guide (v1–v6)

Generated 2026-12-04 from the validators on source commit `7c0441b403e7e2739f0a8697a453ac139e3b38ca` and read-only StudyWiz inventory. Technical reference only; not pedagogical approval.

## Authoring envelope and common event

Author the versioned artifact JSON directly. The importer does not rewrite prose. Header: `schemaVersion`, `authoredWith:"ChatGPT"`, `artifactId`, `metadata`, `canonicalExample`, ordered `events`. Common metadata: `countryCode`, `curriculum`, `curriculumVersion`, `schoolLevel`, `language`, `mathematicalConvention`, `teachingMethod`, `difficultyBand`, `objectiveId`, `learningObjective`. Use `fr`, `Cycle 3`, `MENE2504620A`, and exact grade `CM1`, `CM2`, or `6e`. Copy the exact `objectives.id` and wording from the JSON inventory. Do not substitute `objective_uuid`, infer curriculum from language, or invent success criteria.

An event may contain `eventRef`, `explanation`, optional `question`, `hints:string[]`, optional `visualAid:{kind:'description'|'array'|'place-value',description}`, and optional `remediation:{incorrect,tooLow?,tooHigh?,afterRepeatedErrors?}`. Checkpoint questions must ask a specific mathematical task. Do not reveal its expected response in earlier text, visual, hint, or explanation. Keep all prose, expression, intermediate states, visual references and feedback consistent with the single canonical example. The example must differ from the original homework and its result; never teach the original answer.

## Version contracts

### v1 — written multiplication
`schemaVersion:"stuwy.unified-teaching.v1"`; canonical: `{operation:"multiplication",expression:"33 × 4",left:33,right:4}`. Engine `buildMultiplicationEngine`. Exact refs: `intro`, every `multiplication:digit:row{r}:column{c}`, optional `multiplication:sum:column{c}` for multi-digit multiplier, `complete`. Unit steps are checkpoints. Method `place-value-column`; convention `French written multiplication with place-value columns and carries`; difficulty encodes operand digit lengths. Explain product, incoming carry, written digit and outgoing carry in order.

### v2 — legacy fraction addition
`stuwy.unified-teaching.v2`; canonical `{operation:"fraction-addition",expression:"3/4 + 1/2",left:{numerator:3,denominator:4},right:{numerator:1,denominator:2},targetDenominator:4}`. Proper fractions and bounded integers; target denominator divisible by both and <=12. Ordered refs: `fraction:intro`, `fraction:equivalence`, `fraction:addition`, `fraction:complete`. Client/database validation exists, but current Edge has no v2 retrieval route; do not claim library-backed learner availability.

### v3 — exact numeric/decimal/percentage/proportion
`stuwy.unified-teaching.v3`; canonical `{operation:"decimal-addition",expression:"12.35 + 2",values:["12.35","2"],result:"14.35"}` (JSON decimal syntax uses dot; French presentation may use comma). Task kinds: decimal place-value, addition, subtraction, multiplication, division, comparison, number line, fraction-to-decimal, percentage-of, part-to-percentage, proportion-missing, unit-rate, percentage increase/decrease. Exact refs `number:intro`, `number:checkpoint`, `number:verify`, `number:complete`; BigInt/rational validator recomputes expression/result. Edge narrows eligibility: percentage-of generally 10/25/50 except qualifying 6e objective, and percentage changes are 6e only. Method/convention/difficulty must match server resolver. Do not assume every union member is eligible for every objective.

### v4 — advanced fractions
`stuwy.unified-teaching.v4`; canonical `{operation:"subtraction",expression:"3/4 - 1/4",values:[3,4,1,4],result:"1/2",expectedAnswer:"1/2"}`. Tasks: subtraction, comparison, multiplication, division, representation, equivalent, simplification, number-line, improper-to-mixed, mixed-to-improper. Safe bounded integers, positive denominators, operands exactly match expression; subtraction nonnegative. Refs `fraction:advanced:intro/checkpoint/verify/complete`. Expected answer stays hidden until checkpoint. Method chosen by task; convention `French fraction bar with equal partitions and equivalent fractions`.

### v5 — Phase 7 interactive activities
`stuwy.unified-teaching.v5`; canonical `{family,expression,expectedResult,activity:InteractiveActivitySpec}`. Families: algebra, equations, inequalities, systems, coordinates, linear-functions, graph-fitting, quadratic-functions. Activity must match actual Zod `InteractiveActivitySpec` and family mapping; do not invent a shape. Exactly three refs: `phase7:{family}:intro`, `phase7:{family}:checkpoint`, `phase7:{family}:completion`. Checkpoint requires concrete question, visual, at least two progressive hints and remediation, with no answer leakage. Method, convention and difficulty are family/activity-specific.

### v6 — geometry
`stuwy.unified-teaching.v6`; canonical `{family,task,expression,expectedResult,activity:geometry-interaction}`. Tasks include distance, angle, triangle/quadrilateral classification, line relation, circle measures, perimeter, polygon/composite area, circumference/area, prism volume/surface area, transformations, Pythagoras/Thales and converse, right-triangle trigonometry, similarity, nets, coordinate proof, proof step and construction check. Family/task/activity agree with `unifiedGeometryEngine.ts`; engine recomputes result/tolerance. Exactly refs `geometry:{family}:intro`, `geometry:{family}:checkpoint`, `geometry:{family}:completion`. Checkpoint requires question, visual, >=2 hints and remediation. Convention `exact-coordinates-and-explicit-approximation-tolerance`; method `geometry-{task}-reasoning`. Client engine capability alone is not DB or Edge support; dev geometry fixtures are unapproved.

## Validation and secure import

Existing Admin route: `/admin/reusable-examples`. Current UI parses one JSON artifact per import (file input consumes `files[0]`; paste parses one JSON value). Preview uses `validateImportedUnifiedTeachingArtifact` and `buildUnifiedArtifactDraft`, including deterministic version checks. Save creates technical-valid draft; DB trigger revalidates. Separate authorized human review is required for pedagogical approval. Approval is invalidated on material edit. Edge serves compatible approved artifacts only and fails closed on mismatch; cache lookup does not invoke provider generation.

Batch import is not implemented. Lowest-complexity future improvement: accept object or array; validate and preview each item with per-item diagnostics; insert technically valid items through existing permission/trigger path; report partial success; retain one-by-one explicit human approval. Do not autoapprove.

Use repo fixtures only as schema examples: `src/features/explanations/fixtures/` and `fixtures/phase7/`. They are not stored/approved content.
