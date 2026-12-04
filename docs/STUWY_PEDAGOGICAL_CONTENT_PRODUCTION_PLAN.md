# Pedagogical content production plan

Snapshot 2026-12-04. Read-only StudyWiz data; no authoring, import, approval, or database write performed.

## Inventory and content separation
French Cycle 3 Mathematics edition MENE2504620A applies in 2026–2027: CM1 133 objectives/20 topics; CM2 173/33; Sixième 95/13. No current objectives have linked success-criteria rows. Topic lesson versions: CM2 30 drafts and 3 published; CM1 and Sixième zero observed. Counts do not prove objective coverage. Reusable-example library and generation claims both contain zero rows.

Maintain separate inventories:
- **Learn lessons:** full curriculum lessons, illustrations, exercises, assessment, teacher review and publication. Review existing CM2 versions against objective coverage; do not regenerate or modify.
- **Tutor artifacts:** short, distinct canonical example explanations for homework support. Never count them as lessons or published curriculum content.

## Prioritized authoring proposal
The objective-level candidate register is `STUWY_REUSABLE_EXAMPLE_COVERAGE_MATRIX.csv`; only exact validator and Edge matches are eligible. Unsupported/unclassified objectives stay out until source review.

- **CM1:** start with v1 written multiplication only where objective resolver allows; distinct seeds 23×4, 47×3, 126×5. Then assess exact v3 numeric or v6 geometry candidates one objective at a time.
- **CM2:** map the existing 30 drafts/3 published topic versions to objectives before any lesson work. Consider validated v1 multiplication, v3 decimal/proportion and v4 fraction candidates only when the server compatibility rules pass.
- **Sixième:** prioritize v3 exact decimal/proportion and eligible percentage tasks, v4 advanced fractions, and v5/v6 only for exact activity/objective matches. Do not infer universal geometry support from development fixtures.

Distinct seed sets for supported competencies: multiplication 23×4 / 47×3 / 126×5; decimals 12.35+2 / compare 4.08 and 4.8 / 3.6×0.4; benchmark percentages 25% of 80 / 50% of 46 / 10% of 230; proportionality 3 items for 12 then 5 / unit rate 4 km in 20 min / integer missing-value table; fractions 3/4−1/4 / compare 2/3 and 3/5 / 2/3×3/4. These are candidates, not claims each engine/objective supports them. Reject collision with original expression or result.

## Gates
For each proposed lesson, verify objective coverage and existing version status before authoring. For each artifact: exact curriculum ID/text, applicability, schema, deterministic intermediate math, event order, no checkpoint leakage, distinct example, technical import validation, database trigger, explicit individual human approval, then authenticated compatible-learner retrieval and zero provider calls. Existing authenticated learner acceptance remains a release requirement; it is not replaced by this content-preparation work.

## Importer capability
Current Admin import is one artifact per operation, not a batch. Future smallest enhancement: parse a JSON object or array; independently preview/validate all items; show item-level errors; persist valid drafts via existing secured pathway; report partial success; keep pedagogical approval explicit per artifact. Not implemented here.
