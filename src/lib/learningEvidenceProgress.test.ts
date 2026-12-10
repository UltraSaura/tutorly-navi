import { describe, expect, it } from 'vitest';
import { projectLearningEvidenceProgress } from './learningEvidenceProgress';
import type { LearningEvidenceSnapshot } from '@/services/learningEvidence';

const emptySummary = {
  exposedObjectiveIds: [], assistedObjectiveIds: [], independentObjectiveIds: [], transferObjectiveIds: [],
  historicallyMasteredObjectiveIds: [], reinforcementObjectiveIds: [], historicalIncorrectObjectiveIds: [], unresolvedObjectiveIds: [],
  counts: { exposure: 0, demonstration: 0, guided: 0, incorrect: 0, correct: 0, hint: 0, assisted: 0, independent: 0, disclosure: 0, transfer: 0, completion: 0 },
};
const snapshot = (historical: Partial<typeof emptySummary>, recent: Partial<typeof emptySummary> = {}): LearningEvidenceSnapshot => ({
  historical: { ...emptySummary, ...historical }, recent: { ...emptySummary, ...recent }, availability: 'available',
});

describe('projectLearningEvidenceProgress', () => {
  it('keeps lifetime achievement separate from a recent reinforcement need', () => {
    const result = projectLearningEvidenceProgress([{ id: 't1', name: 'Fractions', slug: 'fractions', objectiveIds: ['o1'] }], snapshot(
      { historicallyMasteredObjectiveIds: ['o1'] }, { reinforcementObjectiveIds: ['o1'] },
    ));
    expect(result.historicalMasteryCount).toBe(1);
    expect(result.recentReinforcementCount).toBe(1);
    expect(result.recommendations[0]).toMatchObject({ topic: { name: 'Fractions' }, needs: 1 });
  });

  it('uses only objective IDs explicitly linked to current curriculum topics', () => {
    const result = projectLearningEvidenceProgress([{ id: 't1', name: 'Fractions', slug: 'fractions', objectiveIds: ['verified'] }], snapshot(
      { historicallyMasteredObjectiveIds: ['verified', 'unmapped'], exposedObjectiveIds: ['unmapped'] },
      { reinforcementObjectiveIds: ['unmapped'] },
    ));
    expect(result.historicalMasteryCount).toBe(1);
    expect(result.recentReinforcementCount).toBe(0);
    expect(result.exposureCount).toBe(0);
  });

  it('prioritizes curriculum topics with recent reinforcement', () => {
    const result = projectLearningEvidenceProgress([
      { id: 't1', name: 'Addition', slug: 'addition', objectiveIds: ['o1'] },
      { id: 't2', name: 'Fractions', slug: 'fractions', objectiveIds: ['o2'] },
    ], snapshot({ historicallyMasteredObjectiveIds: ['o1'] }, { reinforcementObjectiveIds: ['o2'] }));
    expect(result.recommendations.map((item) => item.topic.name)).toEqual(['Fractions']);
  });
});
