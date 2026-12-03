import { describe,expect,it } from 'vitest';
import { buildUnifiedFractionTask,gradeUnifiedFractionAnswer,parseUnifiedFractionExpression } from './unifiedFractionOperations';
import artifactJson from './fixtures/fraction-subtraction-3-4-minus-1-4-v4.chatgpt.json';
import { buildUnifiedArtifactDraft,unifiedArtifactRowMatches,validateImportedUnifiedTeachingArtifact } from './unifiedTeachingArtifactLibrary';
import type { UnifiedAdvancedFractionTeachingArtifact } from './unifiedTeachingArtifact';

describe('Unified Explain advanced fraction engine',()=>{
  it.each([
    ['3/4 − 1/4','1/2'],['3/4 × 2/3','1/2'],['3/4 ÷ 1/2','3/2'],['6/8 en fraction simplifiée','3/4'],['7/4 en nombre mixte','1 3/4'],['1 3/4 en fraction impropre','7/4'],['Placer 3/4 sur la droite','3/4'],['Placer 4/2 sur la droite','2'],
  ])('calculates exact result for %s', (expression,result)=>expect(buildUnifiedFractionTask(parseUnifiedFractionExpression(expression)!).result).toBe(result));
  it('orders fraction comparisons exactly and grades equivalent values',()=>{
    const compare=buildUnifiedFractionTask(parseUnifiedFractionExpression('3/4 ? 2/3')!);
    expect(compare.result).toBe('>');expect(gradeUnifiedFractionAnswer('>',compare)).toBe(true);expect(gradeUnifiedFractionAnswer('<',compare)).toBe(false);
    const equivalent=buildUnifiedFractionTask(parseUnifiedFractionExpression('3/4 = ?/8')!);
    expect(equivalent.result).toBe('6/8');expect(gradeUnifiedFractionAnswer('6',equivalent)).toBe(true);expect(gradeUnifiedFractionAnswer('5',equivalent)).toBe(false);
    expect(buildUnifiedFractionTask(parseUnifiedFractionExpression('Placer 4/2 sur la droite')!).expectedAnswer).toBe('2');
  });
  it('validates unsupported transformations and exact checkpoint grading',()=>{
    expect(parseUnifiedFractionExpression('3/4 + 1/2')).toBeNull();
    expect(()=>buildUnifiedFractionTask(parseUnifiedFractionExpression('1/4 − 3/4')!)).toThrow('negative_fraction_difference_unsupported');
    expect(()=>buildUnifiedFractionTask(parseUnifiedFractionExpression('3/4 ÷ 0/1')!)).toThrow('fraction_division_by_zero');
    expect(()=>buildUnifiedFractionTask(parseUnifiedFractionExpression('3/4 = ?/6')!)).toThrow('unsupported_equivalent_denominator');
    const mixed=buildUnifiedFractionTask(parseUnifiedFractionExpression('7/4 en nombre mixte')!);
    expect(gradeUnifiedFractionAnswer('1 3/4',mixed)).toBe(true);expect(gradeUnifiedFractionAnswer('1 2/4',mixed)).toBe(false);
  });
  it('rejects expression and operand disagreement before building a canonical task',()=>{
    const parsed=parseUnifiedFractionExpression('3/4 − 1/4')!;
    expect(()=>buildUnifiedFractionTask({...parsed,expression:'4/5 − 1/5'})).toThrow('fraction_expression_operands_mismatch');
  });
  it('validates and prepares an authored v4 artifact for the existing shared library',()=>{
    const artifact=artifactJson as unknown as UnifiedAdvancedFractionTeachingArtifact;
    expect(validateImportedUnifiedTeachingArtifact(artifact).issues).toEqual([]);
    const draft=buildUnifiedArtifactDraft(artifact).draft!;
    expect(draft.artifact_schema_version).toBe('stuwy.unified-teaching.v4');
    expect(draft.artifact_kind).toBe('unified_teaching');
    const row={...draft,id:'fraction-v4-fixture',validation_status:'approved' as const,quality_score:1,usage_count:0};
    const metadata={countryCode:'fr',curriculum:'Cycle 3',curriculumVersion:'MENE2504620A',schoolLevel:'CM2',language:'fr' as const,objectiveId:artifact.metadata.objectiveId,learningObjective:artifact.metadata.learningObjective,teachingMethod:artifact.metadata.teachingMethod,mathematicalConvention:artifact.metadata.mathematicalConvention,difficultyBand:artifact.metadata.difficultyBand};
    expect(unifiedArtifactRowMatches(row,metadata,'3/4 − 1/4')).toBe(false);
    expect(unifiedArtifactRowMatches(row,metadata,'2/4 − 0/1')).toBe(false);
    expect(unifiedArtifactRowMatches(row,{...metadata,schoolLevel:'CM1'},'2/4 − 1/4')).toBe(false);
    const invalid=structuredClone(artifact);invalid.canonicalExample.result='2/4';
    expect(validateImportedUnifiedTeachingArtifact(invalid).issues).toContain('advanced fraction canonical result or checkpoint does not match exact deterministic math');
    const leaked=structuredClone(artifact);leaked.events.find(event=>event.eventRef==='fraction:advanced:checkpoint')!.explanation+=' La réponse est 1/2.';
    expect(validateImportedUnifiedTeachingArtifact(leaked).issues).toContain('advanced fraction checkpoint answer is disclosed before a response');
  });
});
