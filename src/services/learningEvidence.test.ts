import { describe, expect, it } from 'vitest';
import { createLearningSessionId, getLearningEvidenceSummary, learningEvidenceEnabled } from './learningEvidence';

describe('learning evidence', () => {
  it('creates an opaque UUID session identifier', () => {
    expect(createLearningSessionId()).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('keeps the adaptive summary empty until the evidence migration and flag are enabled', async () => {
    const summary = await getLearningEvidenceSummary('00000000-0000-4000-8000-000000000001');
    expect(learningEvidenceEnabled).toBe(false);
    expect(summary.exposedObjectiveIds).toEqual([]);
    expect(summary.assistedObjectiveIds).toEqual([]);
    expect(summary.independentObjectiveIds).toEqual([]);
    expect(summary.transferObjectiveIds).toEqual([]);
    expect(summary.reinforcementObjectiveIds).toEqual([]);
  });
});
