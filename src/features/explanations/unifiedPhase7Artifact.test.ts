import { describe, expect, it, vi } from 'vitest';
import { phase7TeachingFixtures } from './phase7TeachingFixtures';
import { validateImportedUnifiedTeachingArtifact, buildUnifiedArtifactDraft, retrieveApprovedUnifiedPhase7TeachingArtifact, unifiedArtifactRowMatches, type UnifiedArtifactLibraryRow } from './unifiedTeachingArtifactLibrary';
import { isCompatibleApprovedPhase7Row, phase7ArtifactMatchesOriginal, phase7Compatibility, phase7ExpectedResult } from './unifiedPhase7Artifact';
import type { UnifiedPhase7TeachingArtifact } from './unifiedTeachingArtifact';
import { shouldUseExistingMathActivityDemo, shouldUsePhase7ArtifactSession } from './unifiedPhase7Routing';

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: invokeMock } } }));

const artifacts=Object.values(phase7TeachingFixtures) as UnifiedPhase7TeachingArtifact[];
const supportedSources:Record<string,string>={
  algebra:'x + 2', equations:'x + 4 = 9', inequalities:'x + 2 > 5', systems:'x + y = 5; x − y = 1',
  coordinates:'P(2 ; 4)', 'linear-functions':'y = 3x + 2', 'graph-fitting':'Nuage : (−3 ; −1), (−1 ; 1), (1 ; 3), (3 ; 5)',
  'quadratic-functions':'f(x) = (x − 2)² − 9',
};

describe('UnifiedTeachingArtifact v5 Phase 7 family lifecycle',()=>{
  it('routes learner requests to approved-library lookup while preserving non-fixture development demonstrations',()=>{
    expect(shouldUsePhase7ArtifactSession('algebra:tiles',false)).toBe(false);
    expect(shouldUsePhase7ArtifactSession('algebra:tiles',true)).toBe(true);
    expect(shouldUsePhase7ArtifactSession('algebra:expand:(x+2)(x+3)',false)).toBe(true);
    expect(shouldUseExistingMathActivityDemo('algebra:tiles',false)).toBe(true);
    expect(shouldUseExistingMathActivityDemo('algebra:tiles',true)).toBe(false);
  });

  it('validates provider-free, curriculum-bound artifacts for all eight mathematical families',()=>{
    expect(artifacts).toHaveLength(8);
    for(const artifact of artifacts){
      const checked=validateImportedUnifiedTeachingArtifact(artifact);
      expect(checked.issues,artifact.artifactId).toEqual([]);
      const built=buildUnifiedArtifactDraft(artifact);
      expect(built.issues,artifact.artifactId).toEqual([]);
      expect(built.draft?.artifact).toEqual(artifact);
      expect(built.draft?.artifact_schema_version).toBe('stuwy.unified-teaching.v5');
      expect(built.draft?.learning_objective_id).toMatch(/^[0-9a-f-]{36}$/i);
      expect(built.draft?.validation_status).toBe('technical_validated');
      expect(phase7ExpectedResult(artifact.canonicalExample.activity)).toBe(artifact.canonicalExample.expectedResult);
    }
  });

  it('rejects malformed, mathematically wrong, mismatched-family, unsupported-objective and incomplete content',()=>{
    const base=artifacts[0];
    const wrongMath={...base,canonicalExample:{...base.canonicalExample,expectedResult:'x² + 6x + 6'}};
    expect(validateImportedUnifiedTeachingArtifact(wrongMath).issues).toContain('phase 7 canonical result does not match the existing deterministic engine');
    const wrongFamily={...base,canonicalExample:{...base.canonicalExample,family:'equations'}};
    expect(validateImportedUnifiedTeachingArtifact(wrongFamily).issues).toContain('phase 7 family does not match the existing activity kind');
    const wrongObjective={...base,metadata:{...base.metadata,learningObjective:'Placer des coordonnées dans un repère'}};
    expect(validateImportedUnifiedTeachingArtifact(wrongObjective).issues).toContain('curriculum objective is not semantically compatible with the Phase 7 family');
    const missingStages={...base,events:base.events.slice(0,2)};
    expect(validateImportedUnifiedTeachingArtifact(missingStages).issues).toContain('phase 7 artifact requires intro, checkpoint and completion events');
    const unsupported={...base,canonicalExample:{...base.canonicalExample,activity:{...base.canonicalExample.activity,expression:'x / 0'}}};
    expect(validateImportedUnifiedTeachingArtifact(unsupported).issues.length).toBeGreaterThan(0);
  });

  it('requires accurate family metadata and approved state, and rejects expression/result collisions',()=>{
    const artifact=artifacts.find(item=>item.canonicalExample.family==='systems')!;
    const built=buildUnifiedArtifactDraft(artifact);expect(built.draft).toBeTruthy();
    const row={...built.draft!,id:'synthetic-v5-row',validation_status:'approved' as const,quality_score:0,usage_count:0} as UnifiedArtifactLibraryRow;
    expect(unifiedArtifactRowMatches(row,artifact.metadata,supportedSources.systems)).toBe(true);
    expect(unifiedArtifactRowMatches({...row,validation_status:'technical_validated'},artifact.metadata,supportedSources.systems)).toBe(false);
    expect(unifiedArtifactRowMatches({...row,grade_level:'3e'},artifact.metadata,supportedSources.systems)).toBe(false);
    expect(unifiedArtifactRowMatches(row,artifact.metadata,artifact.canonicalExample.expression)).toBe(false);
    expect(phase7ArtifactMatchesOriginal(artifact,supportedSources.systems)).toBe(true);
    expect(phase7ArtifactMatchesOriginal(artifact,'2x + y = 5; x − y = 1')).toBe(false);
    expect(isCompatibleApprovedPhase7Row(row,artifact.metadata as unknown as Record<string,string>,supportedSources.systems)).toBe(true);
    expect(isCompatibleApprovedPhase7Row({...row,validation_status:'technical_validated'},artifact.metadata as unknown as Record<string,string>,supportedSources.systems)).toBe(false);
    expect(isCompatibleApprovedPhase7Row({...row,teaching_method:'unrelated'},artifact.metadata as unknown as Record<string,string>,supportedSources.systems)).toBe(false);
  });

  it('keeps eight fixtures synthetic, then reuses one approved artifact across learners without provider calls',async()=>{
    expect(invokeMock).not.toHaveBeenCalled();
    for(const artifact of artifacts){
      expect(artifact.authoredWith).toBe('ChatGPT');
      expect(artifact.metadata.curriculumVersion).toBe('MENE2602914A');
      expect(artifact.metadata.schoolLevel).toBe('2nde');
      expect(artifact.metadata.objectiveId).not.toMatch(/test|placeholder|fixture/i);
      expect(artifact.events.some(event=>event.question)).toBe(true);
    }
    const artifact=artifacts.find(item=>item.canonicalExample.family==='systems')!;
    const built=buildUnifiedArtifactDraft(artifact);
    const row={...built.draft!,id:'approved-phase7',validation_status:'approved' as const,quality_score:1,usage_count:0};
    invokeMock.mockResolvedValue({data:{artifact,metadata:row,resolvedMetadata:{...artifact.metadata,...phase7Compatibility(artifact.canonicalExample.activity)},id:row.id,providerCalls:0},error:null});
    const params={originalExpression:supportedSources.systems,language:'fr' as const,topicId:'00000000-0000-4000-8000-000000000001',objectiveId:artifact.metadata.objectiveId!};
    const [first,second]=await Promise.all([
      retrieveApprovedUnifiedPhase7TeachingArtifact({...params,learnerId:'learner-one'}),
      retrieveApprovedUnifiedPhase7TeachingArtifact({...params,learnerId:'learner-two'}),
    ]);
    expect(first?.artifact).toEqual(artifact);expect(second?.artifact).toEqual(artifact);
    expect(first?.metadata.objectiveId).toBe(artifact.metadata.objectiveId);
    expect(first?.metadata.teachingMethod).toBe(artifact.metadata.teachingMethod);
    expect(first?.metadata.mathematicalConvention).toBe(artifact.metadata.mathematicalConvention);
    expect(first?.metadata.difficultyBand).toBe(artifact.metadata.difficultyBand);
    expect(invokeMock).toHaveBeenCalledTimes(2);
    expect(invokeMock.mock.calls.every(([,request])=>request.body.requestMode==='unifiedPhase7TeachingArtifactLookup'&&!('modelId' in request.body))).toBe(true);
  });
});
