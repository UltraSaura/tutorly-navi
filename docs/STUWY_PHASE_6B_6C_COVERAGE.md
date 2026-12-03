# Stuwy Phase 6B–6C: Coverage and Reuse Inventory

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

## Artifact and activation boundary

- v1 integer-multiplication and v2 fraction artifacts remain supported by the same library and administrator page. v3 adds exact decimal, percentage and proportionality validation without adding domain-specific tables.
- The additive SQL migration is `20261203142936_unified_numeric_teaching_artifacts_v3.sql`. It extends the existing validation guard and preserves current role checks, approval invalidation, and reviewer identity rules. It is not applied to StudyWiz.
- The source adds `unifiedNumericTeachingArtifactLookup` to the existing `ai-chat` endpoint; the existing v1 lookup path is unchanged. The new path uses the existing learner authorization and returns cache-only results (`providerCalls: 0`). It is not deployed.
- Local authored fixtures are development-only. When a learner context is present, the Phase 6 numeric prototype shows a safe unavailable state until the v3 schema and approved compatible row are available. No local fixture is represented as hosted approved content.
- Percentage-increase/decrease artifacts are not eligible merely because the learner speaks French or is in CM2. Server-side retrieval requires an applicable curriculum objective; a fixture or provider response cannot override that rule.
