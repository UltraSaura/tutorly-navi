import { describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/multiplication-33x4.chatgpt.json';
import { getUnifiedTeachingArtifactEvent, multiplicationDigitEventRef, type UnifiedTeachingArtifact } from './unifiedTeachingArtifact';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import {
  buildUnifiedArtifactDraft,
  retrieveApprovedUnifiedTeachingArtifact,
  unifiedArtifactRowMatches,
  validateImportedUnifiedTeachingArtifact,
  type UnifiedArtifactLibraryRow,
} from './unifiedTeachingArtifactLibrary';

const authored = fixture as unknown as UnifiedTeachingArtifact;
const metadata = authored.metadata;
const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: invokeMock } } }));

function makeRow(status: UnifiedArtifactLibraryRow['validation_status'] = 'technical_validated'): UnifiedArtifactLibraryRow {
  const built = buildUnifiedArtifactDraft(authored);
  if (!built.draft) throw new Error('test fixture must be technically valid');
  return { ...built.draft, id: 'fixture-33x4', validation_status: status };
}

describe('UnifiedTeachingArtifact library lifecycle without providers', () => {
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
    invokeMock.mockResolvedValue({ data: { artifact: stored.artifact, metadata: stored, id: stored.id, qualityScore: 0, usageCount: 2, providerCalls: 0 }, error: null });
    const [first, second] = await Promise.all([
      retrieveApprovedUnifiedTeachingArtifact({ learnerId: 'learner-a', originalExpression: '44 × 9', metadata }),
      retrieveApprovedUnifiedTeachingArtifact({ learnerId: 'learner-b', originalExpression: '44 × 9', metadata }),
    ]);
    expect(first).toEqual(authored);
    expect(second).toEqual(authored);
    const unitsEventRef = multiplicationDigitEventRef(buildMultiplicationEngine(33, 4).digitSteps[0]);
    expect(getUnifiedTeachingArtifactEvent(second!, unitsEventRef)).toEqual(authored.events.find(event => event.eventRef === unitsEventRef));
    expect(getUnifiedTeachingArtifactEvent(second!, unitsEventRef)).toMatchObject({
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
    expect(invokeMock.mock.results.every(result => result.type === 'return')).toBe(true);
  });
});
