import { describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/multiplication-33x4.chatgpt.json';
import fractionV4Fixture from './fixtures/fraction-subtraction-3-4-minus-1-4-v4.chatgpt.json';
import fractionV2Fixture from './fixtures/fraction-addition-3-4-plus-1-2.chatgpt.json';
import { getUnifiedTeachingArtifactEvent, multiplicationDigitEventRef, type UnifiedFractionTeachingArtifact, type UnifiedTeachingArtifact } from './unifiedTeachingArtifact';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildUnifiedFractionTask, parseUnifiedFractionExpression } from './unifiedFractionOperations';
import { isCompatibleApprovedAdvancedFractionRow } from './unifiedAdvancedFractionLookup';
import type { UnifiedAdvancedFractionTeachingArtifact } from './unifiedTeachingArtifact';
import {
  buildUnifiedArtifactDraft,
  expandArtifactImportPayload,
  prepareUnifiedArtifactImportBatch,
  retrieveApprovedUnifiedFractionAdditionArtifact,
  retrieveApprovedUnifiedAdvancedFractionTeachingArtifact,
  retrieveApprovedUnifiedTeachingArtifact,
  resolveLibraryFirstExample,
  unifiedArtifactRowMatches,
  validateImportedUnifiedTeachingArtifact,
  type UnifiedArtifactLibraryRow,
} from './unifiedTeachingArtifactLibrary';

const authored = fixture as unknown as UnifiedTeachingArtifact;
const metadata = { ...authored.metadata, objectiveId: '4cf5868c-d080-4ce0-8417-d2bd840297a0' };
const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: invokeMock } } }));

function makeRow(status: UnifiedArtifactLibraryRow['validation_status'] = 'technical_validated'): UnifiedArtifactLibraryRow {
  const built = buildUnifiedArtifactDraft(authored);
  if (!built.draft) throw new Error('test fixture must be technically valid');
  return { ...built.draft, id: 'fixture-33x4', validation_status: status };
}

describe('UnifiedTeachingArtifact library lifecycle without providers', () => {
  it('previews mixed batch items, reports malformed artifacts, and marks repeated batch entries as duplicates', () => {
    const items = expandArtifactImportPayload('pasted JSON', [authored, fractionV2Fixture, authored, null]);
    const preview = prepareUnifiedArtifactImportBatch(items, []);
    expect(preview.map(item => item.status)).toEqual(['valid', 'valid', 'duplicate', 'rejected']);
    expect(preview[0]).toMatchObject({ artifactId: authored.artifactId, grade: authored.metadata.schoolLevel, operation: 'multiplication' });
    expect(preview[1]).toMatchObject({ artifactId: 'chatgpt-fr-cm2-fraction-addition-3-4-plus-1-2-v1', operation: 'fraction-addition' });
    expect(preview[2].errors[0]).toMatch(/already exists/i);
    expect(preview[3].errors).toContain('invalid UnifiedTeachingArtifact schema');
    expect(preview.slice(0, 2).every(item => item.draft?.validation_status === 'technical_validated')).toBe(true);
    expect(preview.slice(0, 2).every(item => item.draft?.pedagogical_approved_at === null)).toBe(true);
  });

  it('detects an artifact already stored under the complete library identity', () => {
    const stored = makeRow('approved');
    const preview = prepareUnifiedArtifactImportBatch([{ source: 'one.json', value: authored }], [stored]);
    expect(preview[0].status).toBe('duplicate');
    expect(preview[0].errors).toContain('Artifact ID already exists in this batch or library.');
  });

  it('imports the authored fixture verbatim as a technical draft, then retrieves it only after approval', () => {
    const built = buildUnifiedArtifactDraft(authored);
    expect(built.issues).toEqual([]);
    expect(built.draft?.validation_status).toBe('technical_validated');
    expect(built.draft?.artifact).toEqual(authored);
    expect(unifiedArtifactRowMatches(makeRow(), metadata, '44 × 9')).toBe(false);

    const approved = makeRow('approved');
    expect(unifiedArtifactRowMatches(approved, metadata, '44 × 9')).toBe(true);
    expect(unifiedArtifactRowMatches(approved, metadata, '33 × 4')).toBe(false);
    expect(unifiedArtifactRowMatches(approved, metadata, '44 × 3')).toBe(false);
  });

  it('keeps content and metadata edits technically valid but clears approval', () => {
    const existing = makeRow('approved');
    const changed = { ...existing, artifact: { ...authored, artifactId: 'edited-content' }, validation_status: 'technical_validated' as const };
    expect(validateImportedUnifiedTeachingArtifact(changed.artifact).issues).toEqual([]);
    expect(unifiedArtifactRowMatches(changed, metadata, '44 × 9')).toBe(false);
    expect(unifiedArtifactRowMatches({ ...existing, curriculum_version: 'different-version' }, metadata, '44 × 9')).toBe(false);
  });

  it('requires review authorization separately from import authorization', () => {
    const insertDraft = (canWrite: boolean, requestedStatus: string) => canWrite && requestedStatus === 'technical_validated';
    const approve = (canPublish: boolean, row: UnifiedArtifactLibraryRow) => canPublish && row.validation_status === 'technical_validated';
    const draft = makeRow();
    expect(insertDraft(true, 'technical_validated')).toBe(true);
    expect(insertDraft(true, 'approved')).toBe(false);
    expect(approve(false, draft)).toBe(false);
    expect(approve(true, draft)).toBe(true);
  });

  it('retrieves the approved stored artifact for another learner without an AI-provider call', async () => {
    const stored = makeRow('approved');
    invokeMock.mockResolvedValue({ data: { artifact: stored.artifact, metadata: stored, resolvedMetadata: metadata, id: stored.id, qualityScore: 0, usageCount: 2, providerCalls: 0 }, error: null });
    const [first, second] = await Promise.all([
      retrieveApprovedUnifiedTeachingArtifact({ learnerId: 'learner-a', originalExpression: '44 × 9', language: 'fr', topicId: 'topic-id', objectiveId: metadata.objectiveId! }),
      retrieveApprovedUnifiedTeachingArtifact({ learnerId: 'learner-b', originalExpression: '44 × 9', language: 'fr', topicId: 'topic-id', objectiveId: metadata.objectiveId! }),
    ]);
    expect(first?.artifact).toEqual(authored);
    expect(second?.artifact).toEqual(authored);
    expect(second?.metadata).toEqual(metadata);
    expect(resolveLibraryFirstExample(second, '44 × 3')).toBe('33 × 4');
    const unitsEventRef = multiplicationDigitEventRef(buildMultiplicationEngine(33, 4).digitSteps[0]);
    expect(getUnifiedTeachingArtifactEvent(second!.artifact, unitsEventRef)).toEqual(authored.events.find(event => event.eventRef === unitsEventRef));
    expect(getUnifiedTeachingArtifactEvent(second!.artifact, unitsEventRef)).toMatchObject({
      question: 'Combien font 3 × 4 ?',
      hints: authored.events[1].hints,
      visualAid: authored.events[1].visualAid,
      remediation: authored.events[1].remediation,
    });
    expect(invokeMock).toHaveBeenCalledTimes(2);
    expect(invokeMock.mock.calls.map(([name, request]) => [name, request.body.requestMode, request.body.learnerId])).toEqual([
      ['ai-chat', 'unifiedTeachingArtifactLookup', 'learner-a'],
      ['ai-chat', 'unifiedTeachingArtifactLookup', 'learner-b'],
    ]);
    expect(invokeMock.mock.calls.map(([, request]) => request.body)).toEqual([
      { requestMode: 'unifiedTeachingArtifactLookup', language: 'fr', learnerId: 'learner-a', originalExpression: '44 × 9', topicId: 'topic-id', objectiveId: metadata.objectiveId },
      { requestMode: 'unifiedTeachingArtifactLookup', language: 'fr', learnerId: 'learner-b', originalExpression: '44 × 9', topicId: 'topic-id', objectiveId: metadata.objectiveId },
    ]);
    expect(invokeMock.mock.results.every(result => result.type === 'return')).toBe(true);
  });

  it('retrieves an approved v2 fraction-addition artifact and rejects expression/result collisions', async () => {
    const artifact = fractionV2Fixture as unknown as UnifiedFractionTeachingArtifact;
    const built = buildUnifiedArtifactDraft(artifact);
    expect(built.issues).toEqual([]);
    const meta = artifact.metadata;
    const stored = { ...built.draft!, id: 'fraction-v2-stored', validation_status: 'approved' as const };
    invokeMock.mockResolvedValue({ data: { artifact, metadata: stored, resolvedMetadata: meta, id: stored.id, qualityScore: 0, usageCount: 1, providerCalls: 0 }, error: null });
    const request = { learnerId: 'learner-cm2', originalExpression: '2/5 + 1/5', language: 'fr' as const, topicId: 'topic-cm2', objectiveId: meta.objectiveId };
    const hit = await retrieveApprovedUnifiedFractionAdditionArtifact(request);
    expect(hit?.artifact).toEqual(artifact);
    expect(invokeMock.mock.calls.at(-1)?.[1].body.requestMode).toBe('unifiedTeachingArtifactLookup');
    expect(await retrieveApprovedUnifiedFractionAdditionArtifact({ ...request, originalExpression: '3/4 + 1/2' })).toBeNull();
    expect(await retrieveApprovedUnifiedFractionAdditionArtifact({ ...request, originalExpression: '1/2 + 3/4' })).toBeNull();
    expect(invokeMock.mock.calls.every(([, options]) => options.body.learnerId !== 'other-learner')).toBe(true);
  });

  it('fails safely when storage is not activated and never requests a provider fallback', async () => {
    invokeMock.mockClear();
    invokeMock.mockResolvedValue({ data: { unifiedTeachingArtifactUnavailable: true, reason: 'library_unavailable', providerCalls: 0 }, error: null });
    await expect(retrieveApprovedUnifiedTeachingArtifact({ learnerId: 'learner-a', originalExpression: '44 × 9', language: 'fr', topicId: 'topic-id', objectiveId: metadata.objectiveId! })).resolves.toBeNull();
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock.mock.calls[0][1].body.requestMode).toBe('unifiedTeachingArtifactLookup');
    expect(invokeMock.mock.calls[0][1].body).not.toHaveProperty('modelId');
    expect(resolveLibraryFirstExample(null, '44 × 3')).toBe('44 × 3');
  });

  it('retrieves an approved v4 fraction artifact through the shared library cache-only path', async () => {
    const artifact = fractionV4Fixture as unknown as UnifiedAdvancedFractionTeachingArtifact;
    const built = buildUnifiedArtifactDraft(artifact);
    expect(built.issues).toEqual([]);
    expect(built.draft?.example_signature).toBe(`fraction-v4:${artifact.canonicalExample.operation}:${artifact.canonicalExample.values.join('|')}`);
    expect(built.draft?.artifact_schema_version).toBe('stuwy.unified-teaching.v4');
    const stored = { ...built.draft!, id: 'fraction-v4-stored', validation_status: 'approved' as const, quality_score: 1, usage_count: 1 };
    const resolvedMetadata = { ...artifact.metadata, curriculum: 'Cycle 3' };
    const sourceTask = buildUnifiedFractionTask(parseUnifiedFractionExpression('3/4 − 0/1')!);
    expect(isCompatibleApprovedAdvancedFractionRow(stored, resolvedMetadata, sourceTask)).toBe(true);
    expect(isCompatibleApprovedAdvancedFractionRow({ ...stored, validation_status: 'technical_validated' }, resolvedMetadata, sourceTask)).toBe(false);
    expect(isCompatibleApprovedAdvancedFractionRow({ ...stored, grade_level: 'CM1' }, resolvedMetadata, sourceTask)).toBe(false);
    expect(isCompatibleApprovedAdvancedFractionRow(stored, resolvedMetadata, buildUnifiedFractionTask(parseUnifiedFractionExpression('2/4 − 0/1')!))).toBe(false);
    invokeMock.mockResolvedValue({ data: { artifact, metadata: stored, resolvedMetadata, id: stored.id, qualityScore: 1, usageCount: 1, providerCalls: 0 }, error: null });
    const input = { learnerId: 'learner-cm2', originalExpression: '3/4 − 0/1', language: 'fr' as const, topicId: 'topic-id', objectiveId: artifact.metadata.objectiveId };
    const hit = await retrieveApprovedUnifiedAdvancedFractionTeachingArtifact(input);
    expect(hit?.artifact).toEqual(artifact);
    expect(hit?.artifact.canonicalExample.expression).toBe('3/4 − 1/4');
    expect(invokeMock.mock.calls.at(-1)?.[1].body).toMatchObject({ requestMode: 'unifiedAdvancedFractionTeachingArtifactLookup', learnerId: input.learnerId, originalExpression: input.originalExpression });
    expect(invokeMock.mock.calls.at(-1)?.[1].body).not.toHaveProperty('modelId');
    expect(invokeMock.mock.results.at(-1)?.type).toBe('return');
    expect(await retrieveApprovedUnifiedAdvancedFractionTeachingArtifact({ ...input, originalExpression: '3/4 − 1/4' })).toBeNull();
    expect(await retrieveApprovedUnifiedAdvancedFractionTeachingArtifact({ ...input, originalExpression: '2/4 − 0/1' })).toBeNull();
  });
});
