# STUWY Task H — Read-only branch consolidation audit

Audit basis: refreshed `origin` refs on 2026-11-30. No branch was merged or modified.

## Current integration branch

`origin/integration/stuwy-interactive-lessons` is the source of truth for F.08 and Task G. It contains the accepted staging workflow, lesson/evidence/progression surfaces and the calendar corrections. Keep its F.08 migrations, RLS assumptions, published-version workflow, player and existing navigation intact.

## Relevant branch findings

| Branch | Distinct material | Dependency / risk |
| --- | --- | --- |
| `origin/feature/explanation-v2-interactive-math` | Explanation-v2 player, mathematical visuals and interactive activity implementations, plus dedicated QA workflow | Shares lesson-player and visual contracts; integrate selectively only after contract and regression checks. Do not replace the accepted player wholesale. |
| `origin/feature/stuwy-explain-v2` | Stuwy Explain interactive tutor/session persistence and practice integration | Overlaps explanation, practice and student-session surfaces; requires account/RLS and evidence compatibility review. |
| `origin/feature/guided-practice-lessons` | Large practice catalogue, guided-practice assets, E2E coverage and project handover material | Broad divergence (244 files / 19,387 insertions against current integration); cherry-pick only named practice resources or tests after dependency review. |
| `origin/development` | Later development-line admin learning changes | Diverges only modestly in the sampled comparison, but is not a release source; inspect each commit before selective integration. |
| `origin/main` | Production baseline and lesson-theme crash fix | Must remain untouched for Task G/H; no protected merge or production release. |
| `origin/release/v1-stabilization` | Release stabilization fixes | Preserve as reference only; apply only if a concrete regression is demonstrated. |
| `origin/learning`, `origin/practice`, `origin/parent`, `origin/explain` | Older or domain-specific application lines | Not suitable for blind consolidation; compare individual features against current shared types and migrations. |

## Required preservation and integration order

1. Preserve current integration’s F.08 staging schema assumptions, lesson contract, evidence semantics, progression checkpoints, RLS and calendar migration as separate reviewed units.
2. Consolidate explanation-v2 player/visual capabilities only through shared-contract tests and responsive browser checks.
3. Selectively add guided-practice resources and tests, resolving route, activity, objective and evidence dependencies before code integration.
4. Review Stuwy Explain session persistence and practice integration against the existing F.07 resume/evidence model; reject duplicate mastery or navigation systems.
5. Re-run migration replay, full regression, browser widths and signed-in account-isolation checks before any release decision.

No database migration dependency was found that authorizes automatic hosted application of the new calendar migration. The prepared Task G migration must be reviewed and explicitly authorized separately.
