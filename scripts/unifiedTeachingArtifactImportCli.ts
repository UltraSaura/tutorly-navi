import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  expandArtifactImportPayload,
  prepareUnifiedArtifactImportBatch,
  verifyArtifactImportObjectives,
  type ArtifactImportInput,
  type ArtifactImportPreviewItem,
  type UnifiedArtifactLibraryRow,
} from '../src/features/explanations/unifiedTeachingArtifactImport';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../src/integrations/supabase/config';

export const STUWY_STAGING_PROJECT_REF = 'sibprjxhbxahouejygeu';
const PAGE_SIZE = 500;
const QUERY_CHUNK_SIZE = 100;

export type ImportCliOptions = {
  expectedProjectRef: string;
  execute: boolean;
  json: boolean;
  inputPaths: string[];
};

export type ImportCliResult = {
  projectRef: string;
  mode: 'dry-run' | 'execute';
  results: Array<{
    artifactId: string;
    source: string;
    schemaVersion: string;
    exampleSignature: string;
    status: string;
    errors: string[];
    persistedId?: string;
    validationStatus?: string;
    pedagogicalApprovedAt?: string | null;
    artifactMatches?: boolean;
  }>;
  counts: Record<string, number>;
};

export class ImportCliError extends Error {
  constructor(message: string, readonly exitCode: number) {
    super(message);
    this.name = 'ImportCliError';
  }
}

export function parseImportCliArgs(args: string[]): ImportCliOptions | { help: true } {
  let expectedProjectRef = '';
  let execute = false;
  let json = false;
  const inputPaths: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--execute') { execute = true; continue; }
    if (arg === '--dry-run') { execute = false; continue; }
    if (arg === '--json') { json = true; continue; }
    if (arg === '--expected-project-ref') {
      expectedProjectRef = args[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (arg.startsWith('--expected-project-ref=')) {
      expectedProjectRef = arg.slice('--expected-project-ref='.length);
      continue;
    }
    if (arg.startsWith('-')) throw new ImportCliError(`Unknown option: ${arg}`, 2);
    inputPaths.push(arg);
  }
  if (!expectedProjectRef) throw new ImportCliError('--expected-project-ref is required.', 2);
  if (!inputPaths.length) throw new ImportCliError('Provide one or more JSON files or directories.', 2);
  return { expectedProjectRef, execute, json, inputPaths };
}

export async function collectJsonFiles(paths: string[]): Promise<string[]> {
  const found: string[] = [];
  const visited = new Set<string>();
  const visit = async (input: string): Promise<void> => {
    const absolute = path.resolve(input);
    const info = await lstat(absolute).catch(() => null);
    if (!info) throw new ImportCliError(`Input path does not exist: ${input}`, 2);
    if (info.isSymbolicLink()) throw new ImportCliError(`Symbolic links are not followed: ${input}`, 2);
    if (info.isDirectory()) {
      const directory = await realpath(absolute);
      if (visited.has(directory)) return;
      visited.add(directory);
      const entries = (await readdir(absolute, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (entry.isSymbolicLink()) continue;
        const child = path.join(absolute, entry.name);
        if (entry.isDirectory()) await visit(child);
        else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) found.push(child);
      }
      return;
    }
    if (!info.isFile() || !absolute.toLowerCase().endsWith('.json')) {
      throw new ImportCliError(`Input must be a .json file or directory: ${input}`, 2);
    }
    found.push(absolute);
  };
  for (const input of paths) await visit(input);
  const unique = [...new Set(found.map((file) => path.resolve(file)))].sort((a, b) => a.localeCompare(b));
  if (!unique.length) throw new ImportCliError('No .json files were found in the selected inputs.', 2);
  return unique;
}

export async function loadArtifactInputs(files: string[]): Promise<ArtifactImportInput[]> {
  const inputs: ArtifactImportInput[] = [];
  for (const file of files) {
    let text: string;
    try { text = await readFile(file, 'utf8'); }
    catch { inputs.push({ source: path.basename(file), parseError: 'The JSON file could not be read.' }); continue; }
    try {
      inputs.push(...expandArtifactImportPayload(path.basename(file), JSON.parse(text) as unknown));
    } catch (error) {
      const syntaxError = error instanceof SyntaxError ? error as SyntaxError & { position?: number } : null;
      const messagePosition = syntaxError?.message.match(/position\s+(\d+)/i)?.[1];
      const position = typeof syntaxError?.position === 'number' ? syntaxError.position : messagePosition ? Number(messagePosition) : null;
      const excerpt = position === null ? '' : ` near “${text.slice(Math.max(0, position - 28), Math.min(text.length, position + 28)).replace(/[\r\n\t]+/g, ' ')}”`;
      const location = position === null ? '' : ` at parser position ${position}`;
      inputs.push({ source: path.basename(file), parseError: `Invalid JSON${location}${excerpt}; original file was not modified.` });
    }
  }
  return inputs;
}

export function verifyStagingTarget(expectedProjectRef: string, url: string, configuredProjectRef?: string): string {
  if (expectedProjectRef !== STUWY_STAGING_PROJECT_REF) {
    throw new ImportCliError(`Imports are restricted to StudyWiz staging (${STUWY_STAGING_PROJECT_REF}).`, 2);
  }
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new ImportCliError('Configured Supabase URL is invalid.', 2); }
  const refMatch = parsed.hostname.match(/^([a-z0-9]+)\.supabase\.co$/i);
  const urlRef = refMatch?.[1] ?? '';
  if (parsed.protocol !== 'https:' || urlRef !== STUWY_STAGING_PROJECT_REF || (configuredProjectRef && configuredProjectRef !== urlRef)) {
    throw new ImportCliError(`Configured Supabase endpoint does not match the authorized staging project ${STUWY_STAGING_PROJECT_REF}.`, 2);
  }
  return urlRef;
}

function safePostgrestList(values: string[]) {
  return `(${values.map((value) => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`).join(',')})`;
}

async function fetchPages<T>(makeQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await makeQuery(from, from + PAGE_SIZE - 1);
    if (error) throw new ImportCliError(`Staging data query failed (${error.code ?? 'database error'}).`, 3);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return rows;
  }
}

async function readRelevantLibraryRows(client: SupabaseClient, items: ArtifactImportPreviewItem[]): Promise<UnifiedArtifactLibraryRow[]> {
  const valid = items.filter((item) => ['valid', 'imported', 'imported_unverified'].includes(item.status) && item.draft);
  const signatures = [...new Set(valid.map((item) => item.draft!.example_signature))];
  const artifactIds = [...new Set(valid.map((item) => item.artifactId).filter(Boolean))];
  const rows = new Map<string, UnifiedArtifactLibraryRow>();
  // Restrict duplicate queries to candidate signatures and artifact IDs rather than downloading the whole library.
  for (let offset = 0; offset < Math.max(signatures.length, artifactIds.length); offset += QUERY_CHUNK_SIZE) {
    const signatureChunk = signatures.slice(offset, offset + QUERY_CHUNK_SIZE);
    const idChunk = artifactIds.slice(offset, offset + QUERY_CHUNK_SIZE);
    if (signatureChunk.length) {
      const signatureRows = await fetchPages<UnifiedArtifactLibraryRow>((from, to) =>
        // The generated Supabase Database type predates this already-deployed table.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (client as any).from('pedagogical_example_library').select('*').in('example_signature', signatureChunk).order('id').range(from, to));
      signatureRows.forEach((row) => rows.set(row.id, row));
    }
    if (idChunk.length) {
      const idRows = await fetchPages<UnifiedArtifactLibraryRow>((from, to) =>
        // The generated Supabase Database type predates this already-deployed table.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (client as any).from('pedagogical_example_library').select('*').filter('artifact->>artifactId', 'in', safePostgrestList(idChunk)).order('id').range(from, to));
      idRows.forEach((row) => rows.set(row.id, row));
    }
  }
  return [...rows.values()];
}

async function assertAdminPermissions(client: SupabaseClient, userId: string): Promise<void> {
  for (const capability of ['content.read', 'content.write']) {
    // This RPC is deployed but missing from the checked-in generated Database type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (client as any).rpc('has_admin_permission', { _user_id: userId, _capability: capability });
    if (error) throw new ImportCliError('Could not verify the authenticated administrator permission; no import was attempted.', 3);
    if (data !== true) throw new ImportCliError(`The signed-in account does not have ${capability}; no import was attempted.`, 3);
  }
}

async function verifyObjectives(client: SupabaseClient, items: ArtifactImportPreviewItem[]) {
  return verifyArtifactImportObjectives(items, async (ids) => {
    const [byId, byNewId] = await Promise.all([
      // The objectives catalogue is typed without its id_new compatibility field.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (client as any).from('objectives').select('id,id_new').in('id', ids),
      // The objectives catalogue is typed without its id_new compatibility field.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (client as any).from('objectives').select('id,id_new').in('id_new', ids),
    ]);
    const error = byId.error ?? byNewId.error;
    return {
      ids: [...(byId.data ?? []), ...(byNewId.data ?? [])].flatMap((row: { id?: string | null; id_new?: string | null }) => [row.id, row.id_new].filter((id): id is string => Boolean(id))),
      error,
    };
  });
}

export type ImportCliDependencies = {
  createClient: (url: string, key: string, options: Record<string, unknown>) => SupabaseClient;
  prompt: (label: string, secret?: boolean) => Promise<string>;
  write: (text: string) => void;
};

function artifactEqual(a: unknown, b: unknown): boolean {
  const normalize = (value: unknown): unknown => Array.isArray(value)
    ? value.map(normalize)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => [key, normalize(child)]))
      : value;
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

function toReport(projectRef: string, mode: ImportCliResult['mode'], items: ArtifactImportPreviewItem[], persistedRows: UnifiedArtifactLibraryRow[] = []): ImportCliResult {
  const persistedByArtifactId = new Map(persistedRows
    .filter((row) => row.artifact_kind === 'unified_teaching')
    .map((row) => [String((row.artifact as { artifactId?: string })?.artifactId ?? ''), row]));
  const results = items.map((item) => {
    const persisted = persistedByArtifactId.get(item.artifactId);
    const isWritten = item.status === 'imported' || item.status === 'imported_unverified';
    return {
      artifactId: item.artifactId,
      source: item.source,
      schemaVersion: item.artifact?.schemaVersion ?? '',
      exampleSignature: item.draft?.example_signature ?? '',
      status: item.status,
      errors: item.errors,
      ...(persisted ? {
        persistedId: persisted.id,
        validationStatus: persisted.validation_status,
        pedagogicalApprovedAt: persisted.pedagogical_approved_at,
        artifactMatches: artifactEqual(persisted.artifact, item.artifact),
      } : isWritten ? { artifactMatches: false } : {}),
    };
  });
  const counts: Record<string, number> = {};
  for (const row of results) counts[row.status] = (counts[row.status] ?? 0) + 1;
  return { projectRef, mode, results, counts };
}

export async function runArtifactImport(
  options: ImportCliOptions,
  inputs: ArtifactImportInput[],
  dependencies: ImportCliDependencies,
): Promise<{ report: ImportCliResult; exitCode: number }> {
  const projectRef = verifyStagingTarget(options.expectedProjectRef, SUPABASE_URL, import.meta.env.VITE_SUPABASE_PROJECT_ID);
  let client: SupabaseClient | null = null;
  let password = '';
  let email = '';
  let report: ImportCliResult | null = null;
  try {
    client = dependencies.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: true, detectSessionInUrl: false, persistSession: false },
    });
    email = await dependencies.prompt('Administrator email: ');
    password = await dependencies.prompt('Administrator password (input hidden): ', true);
    const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({ email: email.trim(), password });
    password = '';
    email = '';
    if (signInError || !signedIn.user || !signedIn.session) {
      throw new ImportCliError('Authentication failed; response details are withheld and no database write was attempted.', 3);
    }

    const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) throw new ImportCliError('Could not verify the session assurance level; no database write was attempted.', 3);
    if (assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2') {
      const { data: factorData, error: factorsError } = await client.auth.mfa.listFactors();
      if (factorsError) throw new ImportCliError('Could not list MFA factors; no database write was attempted.', 3);
      const factors = factorData.totp.filter((factor) => factor.status === 'verified');
      if (!factors.length) throw new ImportCliError('Additional MFA is required, but no verified TOTP factor is available. Use the existing Admin browser sign-in; MFA was not bypassed.', 3);
      const selected = factors.length === 1 ? factors[0] : factors[Number(await dependencies.prompt(`Select verified TOTP factor (1-${factors.length}): `)) - 1];
      if (!selected) throw new ImportCliError('No valid MFA factor was selected; no database write was attempted.', 3);
      const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId: selected.id });
      if (challengeError || !challenge.id) throw new ImportCliError('MFA challenge failed; no database write was attempted.', 3);
      const code = await dependencies.prompt('Authenticator code (input hidden): ', true);
      const { error: verifyError } = await client.auth.mfa.verify({ factorId: selected.id, challengeId: challenge.id, code });
      if (verifyError) throw new ImportCliError('MFA verification failed; no database write was attempted.', 3);
      const { data: verifiedAssurance, error: verifiedAssuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (verifiedAssuranceError || verifiedAssurance.currentLevel !== 'aal2') throw new ImportCliError('The session did not reach the required MFA assurance level; no database write was attempted.', 3);
    }

    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) throw new ImportCliError('Could not confirm the authenticated user; no database write was attempted.', 3);
    await assertAdminPermissions(client, userData.user.id);

    const locallyPrepared = prepareUnifiedArtifactImportBatch(inputs, []);
    const objectiveChecked = await verifyObjectives(client, locallyPrepared);
    const existing = await readRelevantLibraryRows(client, objectiveChecked);
    const preview = prepareUnifiedArtifactImportBatch(inputs, existing);
    const finalPreview = await verifyObjectives(client, preview);

    if (!options.execute) {
      report = toReport(projectRef, 'dry-run', finalPreview);
      return { report, exitCode: finalPreview.some((item) => item.status === 'rejected' || item.status === 'failed') ? 1 : 0 };
    }

    const valid = finalPreview.filter((item) => item.status === 'valid');
    if (!valid.length) {
      report = toReport(projectRef, 'execute', finalPreview);
      return { report, exitCode: finalPreview.some((item) => item.status === 'rejected') ? 1 : 0 };
    }
    const confirmation = await dependencies.prompt(`Type "IMPORT ${STUWY_STAGING_PROJECT_REF}" to insert ${valid.length} technical draft(s): `);
    if (confirmation !== `IMPORT ${STUWY_STAGING_PROJECT_REF}`) {
      finalPreview.forEach((item) => { if (item.status === 'valid') item.status = 'cancelled'; });
      report = toReport(projectRef, 'execute', finalPreview);
      return { report, exitCode: 0 };
    }

    const written = [...finalPreview];
    for (let index = 0; index < written.length; index += 1) {
      const item = written[index];
      if (item.status !== 'valid' || !item.draft) continue;
      try {
        // The generated Supabase Database type predates this already-deployed table.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await (client as any).from('pedagogical_example_library').insert({
          ...item.draft,
          validation_status: 'technical_validated',
          pedagogical_approved_at: null,
          pedagogical_approved_by: null,
        });
        if (error) {
          const code = String(error.code ?? '');
          written[index] = code === '23505'
            ? { ...item, status: 'duplicate', errors: [...item.errors, 'A matching artifact was stored concurrently; no existing content was overwritten.'] }
            : code === '42501'
              ? { ...item, status: 'failed', errors: [...item.errors, 'Database authorization rejected this import.'] }
              : { ...item, status: 'failed', errors: [...item.errors, `Database rejected this artifact (${code || 'unknown error'}); diagnostic details withheld.`] };
        } else written[index] = { ...item, status: 'imported' };
      } catch {
        written[index] = { ...item, status: 'failed', errors: [...item.errors, 'Import request failed; no sensitive diagnostics were logged.'] };
      }
    }

    let persistedRows: UnifiedArtifactLibraryRow[] = [];
    try {
      persistedRows = await readRelevantLibraryRows(client, written.filter((item) => item.status === 'imported'));
    } catch {
      written.forEach((item, index) => {
        if (item.status === 'imported') written[index] = { ...item, status: 'imported_unverified', errors: [...item.errors, 'Write completed but authenticated read-back failed; rerun dry-run before retrying.'] };
      });
    }
    const persistedByArtifactId = new Map(persistedRows
      .filter((row) => row.artifact_kind === 'unified_teaching')
      .map((row) => [String((row.artifact as { artifactId?: string })?.artifactId ?? ''), row]));
    written.forEach((item, index) => {
      if (item.status !== 'imported') return;
      const row = persistedByArtifactId.get(item.artifactId);
      const validDraftState = Boolean(row && row.validation_status === 'technical_validated'
        && row.pedagogical_approved_at === null
        && row.learning_objective_id === item.draft?.learning_objective_id
        && row.curriculum_version === item.draft?.curriculum_version
        && row.grade_level === item.draft?.grade_level
        && row.country_code === item.draft?.country_code
        && row.curriculum_key === item.draft?.curriculum_key
        && row.learning_objective === item.draft?.learning_objective
        && row.teaching_method === item.draft?.teaching_method
        && row.mathematical_convention === item.draft?.mathematical_convention
        && row.difficulty_band === item.draft?.difficulty_band
        && row.artifact_schema_version === item.draft?.artifact_schema_version
        && artifactEqual(row.artifact, item.artifact));
      if (!validDraftState) written[index] = { ...item, status: 'imported_unverified', errors: [...item.errors, 'Persisted record did not match the requested technical-draft state; stop and inspect before retrying.'] };
    });

    report = toReport(projectRef, 'execute', written, persistedRows);
    const needsReadBackRecovery = written.some((item) => item.status === 'imported_unverified');
    const hasPartialFailure = written.some((item) => item.status === 'failed' || item.status === 'rejected');
    return { report, exitCode: needsReadBackRecovery ? 5 : hasPartialFailure ? 4 : 0 };
  } catch (error) {
    if (error instanceof ImportCliError) throw error;
    throw new ImportCliError('Import stopped safely; diagnostic details were withheld.', 3);
  } finally {
    password = '';
    email = '';
    if (client) {
      try { await client.auth.signOut({ scope: 'local' }); } catch { /* sign-out is best-effort; tokens were never persisted */ }
      client = null;
    }
  }
}

export const __artifactImportCliTest = { safePostgrestList, artifactEqual, toReport, PAGE_SIZE, QUERY_CHUNK_SIZE };
