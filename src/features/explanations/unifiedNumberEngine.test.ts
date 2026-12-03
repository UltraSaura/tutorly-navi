import { describe, expect, it } from 'vitest';
import decimalArtifact from './fixtures/decimal-addition-12-35-plus-2-v3.chatgpt.json';
import percentageArtifact from './fixtures/percentage-25-of-80-v3.chatgpt.json';
import proportionArtifact from './fixtures/proportion-3-to-12-5-v3.chatgpt.json';
import { validateImportedUnifiedTeachingArtifact, buildUnifiedArtifactDraft, resolveLibraryFirstExample, unifiedArtifactRowMatches } from './unifiedTeachingArtifactLibrary';
import { buildUnifiedNumberTask, formatExactDecimal, isUnifiedNumberExpression, parseExactNumber, parseUnifiedNumberExpression, rational } from './unifiedNumberEngine';

describe('Unified Explain exact decimal, percentage, and proportionality engine', () => {
  it('uses exact rational arithmetic and French decimal comma formatting', () => {
    expect(buildUnifiedNumberTask({kind:'decimal-addition',values:['12,35','2']}).result).toBe('14,35');
    expect(buildUnifiedNumberTask({kind:'decimal-subtraction',values:['12,35','2,7']}).result).toBe('9,65');
    expect(buildUnifiedNumberTask({kind:'decimal-multiplication',values:['0,25','0,4']}).result).toBe('0,1');
    expect(buildUnifiedNumberTask({kind:'decimal-division',values:['8,4','4']}).result).toBe('2,1');
    expect(buildUnifiedNumberTask({kind:'decimal-comparison',values:['2,05','2,5']}).result).toBe('-1');
    expect(buildUnifiedNumberTask({kind:'decimal-number-line',values:['1,25']}).result).toBe('1,25');
    expect(buildUnifiedNumberTask({kind:'fraction-to-decimal',values:['3','4']}).result).toBe('0,75');
  });

  it('calculates percent, proportion, unit rate, and percentage changes without float arithmetic', () => {
    expect(buildUnifiedNumberTask({kind:'percentage-of',values:['25','80']}).result).toBe('20');
    expect(buildUnifiedNumberTask({kind:'part-to-percentage',values:['20','80']}).result).toBe('25');
    expect(buildUnifiedNumberTask({kind:'proportion-missing',values:['3','12','5']}).result).toBe('20');
    expect(buildUnifiedNumberTask({kind:'unit-rate',values:['3','12']}).result).toBe('4');
    expect(buildUnifiedNumberTask({kind:'percentage-increase',values:['10','80']}).result).toBe('88');
    expect(buildUnifiedNumberTask({kind:'percentage-decrease',values:['10','80']}).result).toBe('72');
    expect(buildUnifiedNumberTask({kind:'percentage-increase',values:['10','80']}).steps[1].expectedAnswer).toBe('8');
    expect(formatExactDecimal(rational(1n,3n))).toBe('1/3');
    expect(()=>parseExactNumber('1,2,3')).toThrow();
    expect(()=>buildUnifiedNumberTask({kind:'decimal-division',values:['1','0']})).toThrow('division_by_zero');
  });

  it('parses only complete supported tasks', () => {
    expect(parseUnifiedNumberExpression('12,35 + 2')?.kind).toBe('decimal-addition');
    expect(parseUnifiedNumberExpression('25 % de 80')?.kind).toBe('percentage-of');
    expect(parseUnifiedNumberExpression('3 → 12 ; 5 → ?')?.kind).toBe('proportion-missing');
    expect(parseUnifiedNumberExpression('80 après augmentation de 10 %')?.values).toEqual(['10','80']);
    expect(parseUnifiedNumberExpression('80 après réduction de 10 %')?.kind).toBe('percentage-decrease');
    expect(parseUnifiedNumberExpression('12 ÷ 3 pour une unité')?.values).toEqual(['3','12']);
    expect(parseUnifiedNumberExpression('20 sur 80 en pourcentage')?.kind).toBe('part-to-percentage');
    expect(parseUnifiedNumberExpression('Décomposer 12,35')?.kind).toBe('decimal-place-value');
    expect(parseUnifiedNumberExpression('12,3 nonsense 4')).toBeNull();
    expect(isUnifiedNumberExpression('33 × 4')).toBe(false);
    expect(isUnifiedNumberExpression('12,35 + 2')).toBe(true);
    expect(isUnifiedNumberExpression('8,4 ÷ 4')).toBe(true);
    expect(isUnifiedNumberExpression('8,4 ÷ 0')).toBe(false);
  });

  it.each([decimalArtifact,percentageArtifact,proportionArtifact])('validates authored v3 artifact $artifactId against the exact engine',artifact=>{
    const checked=validateImportedUnifiedTeachingArtifact(artifact);
    expect(checked.issues).toEqual([]);
    expect(buildUnifiedArtifactDraft(artifact).draft?.validation_status).toBe('technical_validated');
  });

  it('uses the stored canonical v3 example only for an exact approved educational context', () => {
    const artifact=percentageArtifact;
    const draft=buildUnifiedArtifactDraft(artifact).draft!;
    const row={...draft,id:'fixture-row',artifact_kind:'unified_teaching' as const,validation_status:'approved' as const,quality_score:1,usage_count:0};
    const metadata={countryCode:'fr',curriculum:'Cycle 3',curriculumVersion:'MENE2504620A',schoolLevel:'CM2',language:'fr' as const,objectiveId:artifact.metadata.objectiveId,learningObjective:artifact.metadata.learningObjective,teachingMethod:artifact.metadata.teachingMethod,mathematicalConvention:artifact.metadata.mathematicalConvention,difficultyBand:artifact.metadata.difficultyBand};
    expect(unifiedArtifactRowMatches(row,metadata,'10 % de 80')).toBe(true);
    expect(resolveLibraryFirstExample({artifact},'15 % de 80')).toBe('25 % de 80');
    expect(unifiedArtifactRowMatches(row,{...metadata,schoolLevel:'CM1'},'10 % de 80')).toBe(false);
    expect(unifiedArtifactRowMatches({...row,validation_status:'technical_validated'},metadata,'10 % de 80')).toBe(false);
    expect(unifiedArtifactRowMatches(row,metadata,'20 % de 100')).toBe(false);
  });

  it('rejects incorrect canonical results, missing events, checkpoint answer leaks, and placeholder text', () => {
    const bad=structuredClone(percentageArtifact) as typeof percentageArtifact;
    bad.canonicalExample.result='21';
    bad.events=bad.events.filter(event=>event.eventRef!=='number:verify');
    bad.events.find(event=>event.eventRef==='number:checkpoint')!.explanation+=' La réponse est 20.';
    bad.events[0].explanation+=' undefined';
    const issues=validateImportedUnifiedTeachingArtifact(bad).issues.join('|');
    expect(issues).toContain('does not match exact deterministic arithmetic');
    expect(issues).toContain('cover the deterministic teaching sequence exactly');
    expect(issues).toContain('checkpoint answer is disclosed');
    expect(issues).toContain('unresolved explanation value');
    const mismatchedExpression=structuredClone(percentageArtifact) as typeof percentageArtifact;
    mismatchedExpression.canonicalExample.expression='20 % de 80';
    expect(validateImportedUnifiedTeachingArtifact(mismatchedExpression).issues).toContain('numeric expression or result does not match exact deterministic arithmetic');
  });
});
