import { describe, expect, it } from 'vitest';
import { createLearningSessionId, getLearningEvidenceSummary, learningEvidenceEnabled, summarizeLearningEvidenceRows } from './learningEvidence';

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

  it('does not count exposure or demonstration as mastery', () => {
    const summary = summarizeLearningEvidenceRows([
      { objective_id: 'obj-1', evidence_class: 'exposure', occurred_at: '2026-01-01' },
      { objective_id: 'obj-1', evidence_class: 'demonstration', occurred_at: '2026-01-02' },
    ]);
    expect(summary.historicallyMasteredObjectiveIds).toEqual([]);
    expect(summary.reinforcementObjectiveIds).toEqual([]);
  });

  it('keeps recent assisted success as reinforcement after historic independent success', () => {
    const summary = summarizeLearningEvidenceRows([
      { objective_id: 'obj-1', evidence_class: 'independent', occurred_at: '2026-01-01' },
      { objective_id: 'obj-1', evidence_class: 'assisted', occurred_at: '2026-01-02' },
    ]);
    expect(summary.historicallyMasteredObjectiveIds).toEqual(['obj-1']);
    expect(summary.reinforcementObjectiveIds).toEqual(['obj-1']);
    expect(summary.unresolvedObjectiveIds).toEqual(['obj-1']);
  });

  it('keeps a recent incorrect attempt visible after historic independent success', () => {
    const summary = summarizeLearningEvidenceRows([
      { objective_id: 'obj-1', evidence_class: 'independent', occurred_at: '2026-01-01' },
      { objective_id: 'obj-1', evidence_class: 'incorrect', occurred_at: '2026-01-02' },
    ]);
    expect(summary.historicallyMasteredObjectiveIds).toEqual(['obj-1']);
    expect(summary.reinforcementObjectiveIds).toEqual(['obj-1']);
    expect(summary.historicalIncorrectObjectiveIds).toEqual([]);
  });

  it('clears current reinforcement only after a later independent success', () => {
    const summary = summarizeLearningEvidenceRows([
      { objective_id: 'obj-1', evidence_class: 'incorrect', occurred_at: '2026-01-01' },
      { objective_id: 'obj-1', evidence_class: 'independent', occurred_at: '2026-01-02' },
    ]);
    expect(summary.historicallyMasteredObjectiveIds).toEqual(['obj-1']);
    expect(summary.reinforcementObjectiveIds).toEqual([]);
    expect(summary.historicalIncorrectObjectiveIds).toEqual(['obj-1']);
  });

  it('uses sequence numbers to order same-session events sharing a timestamp', () => {
    const summary = summarizeLearningEvidenceRows([
      { objective_id: 'obj-1', evidence_class: 'independent', occurred_at: 'same', session_id: 's', sequence_number: 1 },
      { objective_id: 'obj-1', evidence_class: 'incorrect', occurred_at: 'same', session_id: 's', sequence_number: 2 },
    ]);
    expect(summary.reinforcementObjectiveIds).toEqual(['obj-1']);
  });
});
