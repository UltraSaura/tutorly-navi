import { describe, expect, it } from 'vitest';
import { classifyIntegerMultiplication, currentSchoolYear, resolveAuthoritativeUnifiedArtifactMetadata, type AuthoritativeArtifactContext } from './unifiedArtifactCurriculum';

const now = new Date('2026-12-02T12:00:00Z');
const base: AuthoritativeArtifactContext = {
  countryCode: 'fr', grade: 'cm1', topicCountryCode: 'fr', topicGrade: 'CM1',
  topicSubjectId: 'math-subject', objectiveSubjectId: 'math-subject', objectiveId: 'objective-existing',
  objectiveLevel: 'CM1', objectiveText: 'Poser et effectuer des multiplications de deux nombres entiers',
  objectiveLinkedToTopic: true, subjectSlug: 'mathematiques',
  applicability: [{ schoolYear: '2026-2027', status: 'en_vigueur', validFrom: '2026-09-01', validUntil: null,
    editionStatus: 'active', editionSubjectId: 'math-subject', subjectId: 'math-subject', cycle: 'cycle 3',
    boUrl: 'https://www.education.gouv.fr/bo/2025/Hebdo16/MENE2504620A' }],
};

describe('authoritative curriculum resolution for stored multiplication artifacts', () => {
  it('derives metadata from a linked objective and current official applicability', () => {
    const result = resolveAuthoritativeUnifiedArtifactMetadata({ authority: base, originalExpression: '44 × 9', language: 'fr', now });
    expect(result.reason).toBeNull();
    expect(result.metadata).toMatchObject({ countryCode: 'fr', curriculum: 'Cycle 3', curriculumVersion: 'MENE2504620A',
      schoolLevel: 'CM1', objectiveId: 'objective-existing', teachingMethod: 'place-value-column', difficultyBand: 'two-digit-by-one-digit' });
  });

  it('fails closed when current in-force data is absent or only transitional', () => {
    const stale = { ...base, applicability: base.applicability.map(row => ({ ...row, schoolYear: '2025-2026', status: 'transitoire' })) };
    expect(resolveAuthoritativeUnifiedArtifactMetadata({ authority: stale, originalExpression: '44 × 9', language: 'fr', now }).reason)
      .toBe('no_unique_current_curriculum_applicability');
  });

  it('does not infer curriculum from language and rejects a different country, grade, subject or objective', () => {
    expect(resolveAuthoritativeUnifiedArtifactMetadata({ authority: { ...base, countryCode: null }, originalExpression: '44 × 9', language: 'fr', now }).metadata).toBeNull();
    expect(resolveAuthoritativeUnifiedArtifactMetadata({ authority: { ...base, countryCode: 'be' }, originalExpression: '44 × 9', language: 'fr', now }).metadata).toBeNull();
    expect(resolveAuthoritativeUnifiedArtifactMetadata({ authority: { ...base, topicGrade: 'CE2' }, originalExpression: '44 × 9', language: 'fr', now }).metadata).toBeNull();
    expect(resolveAuthoritativeUnifiedArtifactMetadata({ authority: { ...base, objectiveLinkedToTopic: false }, originalExpression: '44 × 9', language: 'fr', now }).metadata).toBeNull();
    expect(resolveAuthoritativeUnifiedArtifactMetadata({ authority: { ...base, subjectSlug: 'francais' }, originalExpression: '44 × 9', language: 'fr', now }).metadata).toBeNull();
  });

  it('classifies only safe integer multiplication and derives digit-width difficulty', () => {
    expect(classifyIntegerMultiplication('242 × 46')?.difficultyBand).toBe('three-digit-by-two-digit');
    expect(classifyIntegerMultiplication('84 ÷ 7')).toBeNull();
    expect(classifyIntegerMultiplication('9007199254740991 × 9')).toBeNull();
    expect(currentSchoolYear(now)).toBe('2026-2027');
  });
});
