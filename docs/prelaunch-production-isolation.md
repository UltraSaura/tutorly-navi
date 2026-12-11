# Pre-launch environment isolation and production preparation

## Current state

- StudyWiz (`sibprjxhbxahouejygeu`) remains the development and staging project.
- `tutorly-prod` (`urskkwizwutodikgznas`) is the existing future production project. It is currently inactive; activating it may change billing, so this guide does not activate it.
- The accepted app client defaults to StudyWiz. Production-scoped Vercel variables were previously observed targeting StudyWiz. The corrective build guard in `scripts/deployment-target.mjs` now rejects that configuration.
- The owner states there are no real users. The public Vercel domain's usage could not be verified because analytics are disabled.

## Production setup sequence

1. **Keep the project inactive until the release owner approves activation and any associated cost.** Do not create another Supabase or Vercel project.
2. Before initialization, inspect `tutorly-prod` for any existing records and schema; preserve anything present. A newly initialized production project must start from the repository's versioned migrations in order, not by copying the StudyWiz database wholesale. The accepted migration replay/security CI is the schema baseline; the production replay must still be verified against that exact commit.
3. Configure the Vercel production environment with `VITE_SUPABASE_URL=https://urskkwizwutodikgznas.supabase.co` and the publishable key issued by `tutorly-prod`. The build guard checks both the URL project ref and JWT key `ref`. Keep Preview on `https://sibprjxhbxahouejygeu.supabase.co` with its matching public key. Never expose a service-role key in the frontend.
4. Configure Auth only after the production domain is assigned: allowed site URL and redirect allowlist, email confirmation, SMTP/password-recovery delivery, and redirect/deep-link behavior. Use separate production identities; do not copy development credentials or sessions.
5. Apply the migration set from the accepted integration commit to an empty or verified production schema using the documented Supabase migration workflow. Record migration versions/checksums and verify RLS, RPC grants, storage policies and critical constraints before importing content.
6. Transfer only owner-approved curriculum, lesson versions that have passed pedagogical review, and their approved assets through the existing curriculum/content import process. Do not copy auth accounts, development activity, student progress, private conversations, invitations or class/homework test records. Preserve all StudyWiz data in place.
7. Deploy only the Edge Functions required by the accepted application. Recreate required secret names in the production project's secure secret manager from the owner's source of truth; do not copy values into Git, client builds, reports or chat. Review `supabase/config.toml` per-function JWT settings and verify every service-backed function's handler authorization.
8. Before onboarding, verify production and Preview requests resolve to their expected Supabase refs, repeat the build guard in Vercel CI, test clean synthetic accounts and RLS isolation, and verify an operator-controlled backup/restore procedure for the new environment.

## Release and rollback for a pre-launch product

There are no live customers to migrate or schedule downtime around. Keep beta onboarding closed until the production project is initialized, isolated and accepted. For an application defect, restore the previous Vercel deployment or revert the application commit. For a database defect before onboarding, stop testing and restore the verified pre-release backup or repair forward from the migration; do not reset or discard StudyWiz. No production deployment or production database operation is authorized by this document.

## Existing low-cost operational signals

Use the existing Vercel deployment/runtime logs and Supabase Edge Function/database logs during a small private beta, with a named operator checking errors and availability. The React error boundary now logs only an allowlisted error type in production; it does not transmit client errors to a monitoring vendor. Client-side centralized monitoring and alert delivery therefore remain unconfigured. Do not turn on analytics, error telemetry, or another vendor until the owner approves the data scope and privacy treatment for minors.

## Staging migration gate

The teacher migration `20261211120000_teacher_portal_completion.sql` must be applied only to StudyWiz after a current restorable backup is verified, prerequisite schema and migration-history differences are checked, existing class memberships are counted, and the owner explicitly authorizes that exact staging operation. Production is excluded. No downtime procedure is required; this remains a pre-launch database change.
