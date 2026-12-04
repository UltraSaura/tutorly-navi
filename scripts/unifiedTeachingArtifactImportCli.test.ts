/* eslint-disable @typescript-eslint/no-explicit-any -- provider-free Supabase client query mock */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import v1 from '../src/features/explanations/fixtures/multiplication-33x4.chatgpt.json';
import v2 from '../src/features/explanations/fixtures/fraction-addition-3-4-plus-1-2.chatgpt.json';
import v3 from '../src/features/explanations/fixtures/decimal-addition-12-35-plus-2-v3.chatgpt.json';
import v4 from '../src/features/explanations/fixtures/fraction-subtraction-3-4-minus-1-4-v4.chatgpt.json';
import { geometryTeachingFixtures } from '../src/features/explanations/geometryTeachingFixtures';
import { phase7TeachingFixtures } from '../src/features/explanations/phase7TeachingFixtures';
import { buildUnifiedArtifactDraft, expandArtifactImportPayload, prepareUnifiedArtifactImportBatch, validateImportedUnifiedTeachingArtifact } from '../src/features/explanations/unifiedTeachingArtifactImport';
import {
  collectJsonFiles,
  ImportCliError,
  loadArtifactInputs,
  parseImportCliArgs,
  runArtifactImport,
  STUWY_STAGING_PROJECT_REF,
  verifyStagingTarget,
} from './unifiedTeachingArtifactImportCli';

const validV1 = v1 as unknown as Record<string, any>;
const validV3 = v3 as unknown as Record<string, any>;
const originalPassword = 'do-not-print-this-password';

function makeClient(options: {
  permission?: (capability: string) => boolean;
  authFails?: boolean;
  mfaRequired?: boolean;
  verifiedTotp?: boolean;
  failInsertFor?: string;
  objectiveIds?: string[];
  existing?: Array<Record<string, any>>;
  auth?: { inserts: Array<Record<string, any>>; options?: Record<string, any>; signOut: ReturnType<typeof vi.fn> };
}) {
  const state = options.auth ?? { inserts: [], signOut: vi.fn() };
  let rows = [...(options.existing ?? [])];
  let mfaVerified = false;
  const objectives = (options.objectiveIds ?? [validV1.metadata.objectiveId]).map((id) => ({ id, id_new: null }));
  const client: any = {
    auth: {
      signInWithPassword: vi.fn(async () => options.authFails
        ? { data: { user: null, session: null }, error: { message: originalPassword } }
        : { data: { user: { id: 'admin-id' }, session: { access_token: 'do-not-return-token' } }, error: null }),
      getUser: vi.fn(async () => ({ data: { user: { id: 'admin-id' } }, error: null })),
      signOut: state.signOut,
      mfa: {
        getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: options.mfaRequired
          ? mfaVerified ? { currentLevel: 'aal2', nextLevel: 'aal2' } : { currentLevel: 'aal1', nextLevel: 'aal2' }
          : { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null })),
        listFactors: vi.fn(async () => ({ data: { totp: options.verifiedTotp ? [{ id: 'factor', status: 'verified' }] : [], phone: [{ id: 'phone', status: 'verified' }] }, error: null })),
        challenge: vi.fn(async () => ({ data: { id: 'challenge' }, error: null })),
        verify: vi.fn(async () => { mfaVerified = true; return { data: {}, error: null }; }),
      },
    },
    rpc: vi.fn(async (_name: string, args: { _capability: string }) => ({ data: options.permission?.(args._capability) ?? true, error: null })),
    from: (table: string) => {
      if (table === 'pedagogical_example_library') {
        const query: any = { rows, filterKey: '', filterValues: [] as string[], start: 0, end: 499 };
        query.select = () => query;
        query.in = (key: string, values: string[]) => { query.filterKey = key; query.filterValues = values; return query; };
        query.filter = (_key: string, _operator: string, values: string) => {
          query.filterKey = 'artifactId';
          query.filterValues = [...values.matchAll(/"((?:\\.|[^"])*)"/g)].map((match) => match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
          return query;
        };
        query.order = () => query;
        query.range = (start: number, end: number) => { query.start = start; query.end = end; return query; };
        query.insert = async (row: Record<string, any>) => {
          state.inserts.push(row);
          if (options.failInsertFor === row.artifact?.artifactId) return { error: { code: '23514' } };
          const artifactId = row.artifact?.artifactId;
          const key = [row.example_signature, row.artifact_kind, row.artifact_schema_version, row.exercise_family, row.teaching_method, row.country_code, row.curriculum_key, row.curriculum_version, row.grade_level, row.language, row.learning_objective_id, row.learning_objective, row.mathematical_convention, row.difficulty_band].join('|');
          const duplicate = rows.some((existing) => {
            const oldKey = [existing.example_signature, existing.artifact_kind, existing.artifact_schema_version, existing.exercise_family, existing.teaching_method, existing.country_code, existing.curriculum_key, existing.curriculum_version, existing.grade_level, existing.language, existing.learning_objective_id, existing.learning_objective, existing.mathematical_convention, existing.difficulty_band].join('|');
            return oldKey === key || existing.artifact?.artifactId === artifactId;
          });
          if (duplicate) return { error: { code: '23505' } };
          rows = [...rows, { ...row, id: `row-${rows.length + 1}` }];
          return { error: null };
        };
        query.then = (resolve: (value: unknown) => void) => {
          const filtered = query.filterKey === 'example_signature'
            ? rows.filter((row) => query.filterValues.includes(row.example_signature))
            : query.filterKey === 'artifactId'
              ? rows.filter((row) => query.filterValues.includes(row.artifact?.artifactId))
              : rows;
          resolve({ data: filtered.slice(query.start, query.end + 1), error: null });
        };
        return query;
      }
      const query: any = { rows: objectives, column: '', values: [] as string[] };
      query.select = () => query;
      query.in = (column: string, values: string[]) => { query.column = column; query.values = values; return query; };
      query.then = (resolve: (value: unknown) => void) => resolve({
        data: objectives.filter((row) => query.column === 'id' ? query.values.includes(row.id) : query.values.includes(row.id_new ?? '')),
        error: null,
      });
      return query;
    },
  };
  state.options = undefined;
  return { client, state, rows: () => rows };
}

function run(options: Parameters<typeof runArtifactImport>[0], inputItems: unknown[], fake: ReturnType<typeof makeClient>, prompts: string[] = []) {
  let promptIndex = 0;
  return runArtifactImport(options, expandArtifactImportPayload('fixture.json', inputItems.length === 1 ? inputItems[0] : inputItems), {
    createClient: (_url, _key, clientOptions) => { fake.state.options = clientOptions; return fake.client; },
    prompt: vi.fn(async () => prompts[promptIndex++] ?? ''),
    write: vi.fn(),
  });
}

describe('Stuwy authenticated batch-import CLI', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('requires an explicit staging project and defaults to dry-run', () => {
    expect(parseImportCliArgs(['--expected-project-ref', STUWY_STAGING_PROJECT_REF, 'a.json'])).toEqual({
      expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: false, json: false, inputPaths: ['a.json'],
    });
    expect(() => verifyStagingTarget('wrong-ref', 'https://sibprjxhbxahouejygeu.supabase.co')).toThrow(ImportCliError);
    expect(() => verifyStagingTarget(STUWY_STAGING_PROJECT_REF, 'http://sibprjxhbxahouejygeu.supabase.co')).toThrow(/does not match/);
  });

  it('validates compatible artifacts across schemas v1-v6 through the shared importer validator', () => {
    const artifacts = [validV1, v2, v3, v4, ...Object.values(phase7TeachingFixtures), ...Object.values(geometryTeachingFixtures)];
    const schemas = new Set(artifacts.map((artifact) => (artifact as any).schemaVersion));
    expect([...schemas].sort()).toEqual([
      'stuwy.unified-teaching.v1', 'stuwy.unified-teaching.v2', 'stuwy.unified-teaching.v3',
      'stuwy.unified-teaching.v4', 'stuwy.unified-teaching.v5', 'stuwy.unified-teaching.v6',
    ]);
    for (const artifact of artifacts) {
      expect(validateImportedUnifiedTeachingArtifact(artifact).issues, (artifact as any).artifactId).toEqual([]);
      const draft = buildUnifiedArtifactDraft(artifact);
      expect(draft.issues).toEqual([]);
      expect(draft.draft?.validation_status).toBe('technical_validated');
      expect(draft.draft?.pedagogical_approved_at).toBeNull();
    }
  });

  it('supports directories with JSON inputs and stable de-duplication of paths', async () => {
    const files = await collectJsonFiles(['src/features/explanations/fixtures/phase7', 'src/features/explanations/fixtures/phase7']);
    expect(files.length).toBeGreaterThan(1);
    expect(files).toEqual([...files].sort((a, b) => a.localeCompare(b)));
    expect(new Set(files).size).toBe(files.length);
  });

  it('reports the original JSON parser position and a short excerpt without repairing invalid JSON', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'stuwy-import-cli-'));
    const file = path.join(directory, 'invalid.json');
    const source = '{"value": 0,7}';
    try {
      await writeFile(file, source, 'utf8');
      const [input] = await loadArtifactInputs([file]);
      expect(input.value).toBeUndefined();
      expect(input.parseError).toContain('parser position');
      expect(input.parseError).toContain('near');
      expect(await readFile(file, 'utf8')).toBe(source);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('runs a read-only dry run and never inserts drafts', async () => {
    const fake = makeClient({});
    const result = await run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: false, json: false, inputPaths: ['fixture.json'] }, [validV1], fake, ['admin@example.test', originalPassword]);
    expect(result.report.counts.valid).toBe(1);
    expect(fake.state.inserts).toHaveLength(0);
    expect(fake.state.options?.auth).toEqual({ autoRefreshToken: true, detectSessionInUrl: false, persistSession: false });
    expect(fake.state.signOut).toHaveBeenCalledOnce();
    expect(JSON.stringify(result.report)).not.toContain(originalPassword);
    expect(JSON.stringify(result.report)).not.toContain('do-not-return-token');
  });

  it('rejects invalid items and reports duplicate items without overwriting existing drafts', async () => {
    const draft = buildUnifiedArtifactDraft(validV1).draft!;
    const existing = { ...draft, id: 'stored-id', validation_status: 'technical_validated', artifact: validV1 };
    const fake = makeClient({ existing: [existing] });
    const invalid = { ...validV1, canonicalExample: { ...validV1.canonicalExample, left: 34 } };
    const result = await run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: false, json: true, inputPaths: ['batch.json'] }, [validV1, invalid], fake, ['admin@example.test', originalPassword]);
    expect(result.report.results.map((item) => item.status)).toEqual(['duplicate', 'rejected']);
    expect(fake.state.inserts).toHaveLength(0);
    expect(fake.rows()).toEqual([existing]);
  });

  it('rejects missing permissions before import and does not persist authentication failures', async () => {
    const noPermission = makeClient({ permission: (capability) => capability === 'content.read' });
    await expect(run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: true, json: false, inputPaths: ['a.json'] }, [validV1], noPermission, ['admin@example.test', originalPassword])).rejects.toThrow(/content.write/);
    expect(noPermission.state.inserts).toHaveLength(0);
    expect(noPermission.state.signOut).toHaveBeenCalledOnce();

    const badAuth = makeClient({ authFails: true });
    await expect(run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: true, json: false, inputPaths: ['a.json'] }, [validV1], badAuth, ['admin@example.test', originalPassword])).rejects.toThrow('Authentication failed; response details are withheld and no database write was attempted.');
    expect(badAuth.state.inserts).toHaveLength(0);
  });

  it('fails closed when MFA is required but the enrolled factor cannot be securely completed', async () => {
    const fake = makeClient({ mfaRequired: true, verifiedTotp: false });
    await expect(run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: true, json: false, inputPaths: ['a.json'] }, [validV1], fake, ['admin@example.test', originalPassword])).rejects.toThrow(/MFA was not bypassed/);
    expect(fake.state.inserts).toHaveLength(0);
  });

  it('completes a verified TOTP challenge without persisting or reporting the one-time code', async () => {
    const fake = makeClient({ mfaRequired: true, verifiedTotp: true });
    const code = '123456';
    const result = await run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: true, json: false, inputPaths: ['a.json'] }, [validV1], fake, ['admin@example.test', originalPassword, code, `IMPORT ${STUWY_STAGING_PROJECT_REF}`]);
    expect(result.report.results[0].status).toBe('imported');
    expect(JSON.stringify(result.report)).not.toContain(code);
    expect(fake.state.signOut).toHaveBeenCalledOnce();
  });

  it('imports only drafts after explicit project confirmation and verifies read-back', async () => {
    const fake = makeClient({});
    const result = await run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: true, json: false, inputPaths: ['a.json'] }, [validV1], fake, ['admin@example.test', originalPassword, `IMPORT ${STUWY_STAGING_PROJECT_REF}`]);
    expect(fake.state.inserts).toHaveLength(1);
    expect(fake.state.inserts[0]).toMatchObject({ validation_status: 'technical_validated', pedagogical_approved_at: null, pedagogical_approved_by: null });
    expect(result.report.results[0]).toMatchObject({ status: 'imported', persistedId: 'row-1', validationStatus: 'technical_validated', pedagogicalApprovedAt: null, artifactMatches: true });
  });

  it('makes retries idempotent and records partial per-artifact failures', async () => {
    const first = makeClient({});
    const execute = { expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: true, json: false, inputPaths: ['batch.json'] };
    const firstResult = await run(execute, [validV1], first, ['admin@example.test', originalPassword, `IMPORT ${STUWY_STAGING_PROJECT_REF}`]);
    expect(firstResult.report.results[0].status).toBe('imported');
    const retry = makeClient({ existing: first.rows() });
    const retryResult = await run({ ...execute, execute: false }, [validV1], retry, ['admin@example.test', originalPassword]);
    expect(retryResult.report.results[0].status).toBe('duplicate');
    expect(retry.state.inserts).toHaveLength(0);

    const partial = makeClient({ failInsertFor: validV3.artifactId, objectiveIds: [validV1.metadata.objectiveId, validV3.metadata.objectiveId] });
    const result = await run(execute, [validV1, validV3], partial, ['admin@example.test', originalPassword, `IMPORT ${STUWY_STAGING_PROJECT_REF}`]);
    expect(result.exitCode).toBe(4);
    expect(result.report.results.map((item) => item.status)).toEqual(['imported', 'failed']);
  });

  it('cancels execution without writes when project confirmation is incorrect', async () => {
    const fake = makeClient({});
    const result = await run({ expectedProjectRef: STUWY_STAGING_PROJECT_REF, execute: true, json: false, inputPaths: ['a.json'] }, [validV1], fake, ['admin@example.test', originalPassword, 'wrong project']);
    expect(result.report.results[0].status).toBe('cancelled');
    expect(fake.state.inserts).toHaveLength(0);
  });

  it('uses the same batch preparation functions as the Admin importer', () => {
    const payload = expandArtifactImportPayload('same.json', [validV1, validV1]);
    const preview = prepareUnifiedArtifactImportBatch(payload, []);
    expect(preview.map((item) => item.status)).toEqual(['valid', 'duplicate']);
  });
});
