# Stuwy teaching artifact import CLI

This command imports ChatGPT-authored UnifiedTeachingArtifact JSON into the StudyWiz **staging** reusable-example library. It calls the same versioned validators, draft builder, and curriculum-objective check used by `/admin/reusable-examples`.

## Requirements

- Run from the repository root in an interactive local terminal.
- Use an ordinary Stuwy administrator account with both `content.read` and `content.write`.
- Authenticate with email/password and, when required, a verified TOTP factor. The CLI fails closed if MFA cannot be completed; it does not disable MFA or initiate phone challenges.
- The configured Supabase URL and project ID must resolve to `sibprjxhbxahouejygeu` (StudyWiz staging).
- The public/publishable key is used only to create a normal authenticated client. **Never provide a service-role or secret key.**

## Dry run (default)

Provide the explicit target reference and one or more files/directories. Directories are scanned recursively for `.json` files in stable path order. A file can contain one artifact or a JSON array.

```sh
npm run import:teaching-artifacts -- \
  --expected-project-ref sibprjxhbxahouejygeu \
  --dry-run \
  "$HOME/Downloads/stuwy_cm1_multiplications_batch_001.json"
```

The dry run signs in through Supabase Auth, checks the session assurance level and the caller's own `content.read` / `content.write` permissions, verifies objective IDs against the curriculum catalogue, and reads only candidate matching rows for duplicate detection. It does not write. The default mode is dry-run even when `--dry-run` is omitted.

For readable output, omit `--json`. Add `--json` for a machine-readable report on stdout; prompts remain on stderr. Passwords and TOTP codes are never echoed. The CLI never accepts credentials through arguments or environment variables.

## Execute after reviewing the dry run

```sh
npm run import:teaching-artifacts -- \
  --expected-project-ref sibprjxhbxahouejygeu \
  --execute \
  "$HOME/Downloads/stuwy_cm1_multiplications_batch_001.json"
```

The CLI repeats authentication, permission checks, objective validation and duplicate detection. It prints each candidate, then requires typing the exact confirmation `IMPORT sibprjxhbxahouejygeu` before the first insert. It inserts only valid, nonduplicate records and forcibly submits `technical_validated` with null pedagogical approval fields. The existing RLS policy, PostgreSQL validation trigger and unique constraint remain authoritative. It never updates or deletes content and never approves pedagogy.

For several files or a directory:

```sh
npm run import:teaching-artifacts -- \
  --expected-project-ref sibprjxhbxahouejygeu \
  --dry-run ./content-batches/cm1-multiplication/*.json

npm run import:teaching-artifacts -- \
  --expected-project-ref sibprjxhbxahouejygeu \
  --execute ./content-batches/cm1-multiplication
```

## Reports and safe retries

Each result includes artifact ID, source filename, schema version, canonical signature, individual status and safe diagnostic. After writes, the CLI reads back persisted rows through the same authenticated client and checks the content, metadata, `technical_validated` state and absence of approval. It reports the database row ID for verified writes.

- `valid`: dry-run candidate ready to import.
- `rejected`: schema, math, curriculum-objective, or JSON validation failed.
- `duplicate`: duplicate in the batch, already in the library, or won by a concurrent import; no overwrite occurred.
- `imported`: persisted and read back as the matching technical draft.
- `imported_unverified`: a write may have completed but read-back/state verification failed. **Stop and run dry-run before any retry.**
- `failed`: a per-artifact database write failed; other valid items continue.
- `cancelled`: the execution confirmation did not match; no write occurred.

Exit codes: `0` all items are valid/imported/duplicate/cancelled; `1` one or more content items were rejected; `2` usage or staging-target mismatch; `3` authentication, MFA, permission or preflight query failure; `4` partial write/database failure; `5` reserved for post-write verification failure.

An idempotent retry is a new dry run followed by an execution run: existing compatible rows and concurrent unique-key conflicts are reported as duplicates, never overwritten. Do not retry an `imported_unverified` result until a dry run confirms its persisted state.

## Security behavior

- Password and TOTP input are read from a no-echo terminal prompt and held only in process memory. The session can refresh in memory for long batches, but `persistSession` is disabled and no storage adapter is configured. The CLI signs out in `finally` and clears password/email references.
- No session token, password, TOTP code, service-role key, artifact payload, or raw authentication error is written to the report. Authentication/database diagnostics are sanitized.
- Wrong or non-HTTPS project endpoints are rejected before login. This CLI is deliberately pinned to StudyWiz staging; changing targets requires a reviewed source change.
- A user without RLS-backed content permissions cannot import. Missing or unsupported MFA fails closed.
- Human pedagogical approval remains an individual Admin action after technical draft import.
