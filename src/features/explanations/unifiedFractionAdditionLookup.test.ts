import { describe, expect, it } from 'vitest';
import artifactJson from './fixtures/fraction-addition-3-4-plus-1-2.chatgpt.json';
import { buildUnifiedArtifactDraft } from './unifiedTeachingArtifactLibrary';
import type { UnifiedFractionTeachingArtifact } from './unifiedTeachingArtifact';
import { fractionAdditionArtifactMatchesLookup, parseFractionAdditionLookup } from './unifiedFractionAdditionLookup';

const artifact = artifactJson as unknown as UnifiedFractionTeachingArtifact;
const metadata = {
  countryCode: artifact.metadata.countryCode,
  curriculum: artifact.metadata.curriculum,
  curriculumVersion: artifact.metadata.curriculumVersion,
  schoolLevel: artifact.metadata.schoolLevel,
  language: artifact.metadata.language,
  objectiveId: artifact.metadata.objectiveId,
  learningObjective: artifact.metadata.learningObjective,
  teachingMethod: artifact.metadata.teachingMethod,
  mathematicalConvention: artifact.metadata.mathematicalConvention,
  difficultyBand: artifact.metadata.difficultyBand,
};
const draft = buildUnifiedArtifactDraft(artifact).draft!;
const row = { ...draft, id: 'stored-v2', validation_status: 'approved' } as unknown as Record<string, unknown>;

describe('shared v2 fraction-addition retrieval compatibility', () => {
  it('parses only deterministic supported fraction sums', () => {
    expect(parseFractionAdditionLookup('2/5 + 1/5')).toMatchObject({ left: { numerator: 2, denominator: 5 }, targetDenominator: 5 });
    expect(parseFractionAdditionLookup('1/7 + 1/5')).toBeNull();
    expect(parseFractionAdditionLookup('3/4 - 1/4')).toBeNull();
  });

  it('accepts only approved exact-metadata artifacts with a different expression and result', () => {
    const source = parseFractionAdditionLookup('2/5 + 1/5')!;
    expect(fractionAdditionArtifactMatchesLookup(row, metadata, source)).toBe(true);
    expect(fractionAdditionArtifactMatchesLookup(row, metadata, parseFractionAdditionLookup('3/4 + 1/2')!)).toBe(false);
    expect(fractionAdditionArtifactMatchesLookup(row, metadata, parseFractionAdditionLookup('1/2 + 3/4')!)).toBe(false);
    expect(fractionAdditionArtifactMatchesLookup({ ...row, validation_status: 'technical_validated' }, metadata, source)).toBe(false);
    expect(fractionAdditionArtifactMatchesLookup(row, { ...metadata, curriculumVersion: 'wrong-edition' }, source)).toBe(false);
    const changed = structuredClone(artifact);
    changed.metadata.schoolLevel = 'CM1';
    expect(fractionAdditionArtifactMatchesLookup({ ...row, artifact: changed }, metadata, source)).toBe(false);
  });
});
