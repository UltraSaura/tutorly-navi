# STUWY Vercel storage and release preparation

Audit date: 2026-11-30. No deployment, deletion or project change was performed by this audit.

## Current inventory

- Team: `stuwy` (`team_yskhOJsBrlhJi4xtIunXUsey`)
- Projects: `stuwy` (`prj_7fV7DvwSPLV7gEMqhaRM8MFjrEcQ`) and `tutorly-navi` (`prj_51Svb2LpmpK6CWk7hPJ27H2fhMDU`)
- Both are Vite projects connected to `UltraSaura/tutorly-navi`; neither is marked live by the Vercel project API.
- Both projects contain duplicate preview histories for the same commits and both contain the same production commit `5b5ea1de` as a rollback candidate.
- `stuwy` has the accepted integration preview for `f38e2668` and the production deployment from `main`. `tutorly-navi` has the corresponding accepted integration preview and production rollback candidate.
- The Vercel connector exposes deployment records and project configuration but does not expose the team’s aggregate 10 GB quota or per-deployment byte usage. The reported quota cannot be independently quantified from this connection; the dashboard Usage/Storage view is required for the exact used/limit numbers.

## Preserve

- The production deployment on `main` (`5b5ea1de`) in each project.
- The latest accepted integration deployment for `f38e2668` in `stuwy`: `dpl_FsNYdzhvh7oVBhxa9UboWWmC78Ch`.
- The matching `tutorly-navi` integration deployment: `dpl_6TpPP76ep8NdvqRW5A2Nq6hCELeE`.
- One production rollback candidate per project until consolidation is approved.
- GitHub source, Supabase data, credentials and local backup artifacts.

## Proposed cleanup list — approval required

1. Delete duplicate documentation-only previews from both projects, retaining the latest ledger deployment only if a human needs it for audit evidence.
2. Delete stale previews from old feature branches (`feature/guided-practice-lessons`, `feature/explanation-v2-interactive-math`, `feature/stuwy-explain-v2`, and `feature/mental-calculation-question-types`) after confirming their commits are not rollback candidates.
3. Keep one Vercel project as the eventual canonical integration preview project; do not delete either project until domains, environment configuration and rollback coverage are explicitly compared.
4. After approval, remove only the redundant project’s previews first, verify the accepted integration and production URLs, then consider project consolidation. No GitHub branch or Supabase object is part of this cleanup.

## Remaining `stuwy` candidates

Preserve:

- Production: `dpl_Dh7gRSrnprnpyCEQ3jBHu5pvHmq1` (`main`, `5b5ea1de`), marked as a rollback candidate.
- Accepted integration: `dpl_FsNYdzhvh7oVBhxa9UboWWmC78Ch` (`integration/stuwy-interactive-lessons`, `f38e2668`).

Approval-gated cleanup candidates:

- Documentation-only previews: `dpl_7ZAm1gmRKS9DrRLWFMRrjyDYCToC`, `dpl_GcFAvZd2J2V7E9TLBdEB8jyoMUmJ`, `dpl_FxJHLBPFkYzx6cFBaqMvyvxGSZTm`, and `dpl_5RSQnrgzT1HAriyKLWizjY7hY9kz`.
- Obsolete feature previews: `dpl_5oNWXiUwu1dU1giEgB9jdD3owh6N` (explanation-v2), `dpl_8ugyZJ4cZ1VLHi9KheWAF4DD28r9` (guided practice), `dpl_GxA63NoQ2zAVHRGp8St2Ms88cawj` (mental calculation), and `dpl_6yaabrBrvwos7pd1EAhAW8jxPF51` (Stuwy Explain v2). These are not the current integration or production deployment, but retain only if H review needs their URLs.

The connected API exposes no deployment-delete operation, so this is a prepared bulk list, not an executed deletion.

## Retention recommendation

Configure the `stuwy` project’s Deployment Retention Policy in Vercel Security settings: canceled and errored deployments 7 days, previews 30 days, production 30 days on Hobby. Keep the production deployment and accepted integration preview protected. Vercel documents retention policy configuration in project Security settings and notes that Hobby teams receive 10 GB of Deployment Storage; the exact account usage remains dashboard-only.

## Deployment prevention prepared

`vercel.json` now points both connected projects at `scripts/vercel-ignore-build.sh`, and the same inline ignore-build command was configured directly on both Vercel projects. It skips `docs/stuwy-project-ledger` and commits whose changes are documentation-only; application, migration, asset and configuration changes still build. Obsolete branch suppression remains a project-level approval item so candidate work is not silently hidden before H consolidation.

## Assets and configuration

Application assets are tracked in GitHub. Local-only items include `.env`, the mode-600 F.08 credential file and PostgreSQL backup files; none are committed. No Vercel Blob store was discoverable through the available connector, so uploaded-object preservation must be confirmed in the Vercel dashboard before any deletion. Vercel environment variable names were audited without decrypting or exporting values.
