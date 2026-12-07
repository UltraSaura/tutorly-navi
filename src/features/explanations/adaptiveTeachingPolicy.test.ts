import { describe, expect, it } from 'vitest';
import { resolveAdaptiveTeachingPolicy, resolveTeachingStage } from './adaptiveTeachingPolicy';
import { multiplicationConceptIntro } from './multiplicationPedagogy';

describe('shared adaptive teaching policy', () => {
  it.each([
    ['CP','early-primary'], ['CE1','early-primary'], ['CE2','primary'], ['CM1','primary'], ['CM2','primary'],
    ['6e','lower-secondary'], ['5ème','lower-secondary'], ['4eme','lower-secondary'], ['3e','lower-secondary'],
    ['2nde','upper-secondary'], ['Seconde','upper-secondary'], ['1ère','upper-secondary'], ['Première','upper-secondary'], ['Terminale','upper-secondary']
  ])('recognizes French grade %s without asserting mastery', (grade, stage) => {
    expect(resolveTeachingStage({ countryCode: 'FR', grade })).toBe(stage);
    expect(resolveAdaptiveTeachingPolicy({ countryCode: 'FR', grade }, 'intensive').approach).toBe('concrete');
    expect(resolveAdaptiveTeachingPolicy({ countryCode: 'FR', grade }, 'independent').approach).toBe('independent');
  });
  it('does not equate unrelated grades or invent curriculum applicability', () => {
    expect(resolveTeachingStage({ countryCode: 'CA', grade: 'CM2' })).toBe('unknown');
    expect(resolveAdaptiveTeachingPolicy({ countryCode: 'US', grade: 'Grade 10' }, 'guided').hasLinkedCurriculumContext).toBe(false);
    expect(resolveAdaptiveTeachingPolicy({ grade: 'Terminale' }, 'guided').approach).toBe('guided');
  });
  it('selects written calculation from linked objective context, not grade alone', () => {
    const profile = { countryCode: 'FR', grade: 'CM1', curriculum: 'Cycle 3', curriculumVersion: 'fixture-edition', topicId: 'fixture-topic', objectiveId: 'fixture-objective', learningObjective: 'Poser et effectuer une multiplication' };
    expect(resolveAdaptiveTeachingPolicy(profile, 'guided').writtenCalculationRequested).toBe(true);
    expect(resolveAdaptiveTeachingPolicy({ ...profile, objectiveId: undefined }, 'guided').writtenCalculationRequested).toBe(false);
    expect(multiplicationConceptIntro(33, 6, 'CM1', 'guided', profile)).toContain('calcul posé');
    expect(multiplicationConceptIntro(33, 6, 'Terminale', 'intensive', { ...profile, grade: 'Terminale' })).toContain('6 boîtes');
    expect(multiplicationConceptIntro(33, 6, 'CM2', 'guided', { countryCode: 'CA', grade: 'CM2' })).not.toContain('calcul posé');
  });
});
