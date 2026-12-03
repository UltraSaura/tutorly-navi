import { describe, expect, it } from 'vitest';
import { geometryTeachingFixtures } from './geometryTeachingFixtures';
import { validateUnifiedGeometryTeachingArtifact, geometryArtifactMatchesOriginal } from './unifiedGeometryArtifact';
import { buildUnifiedArtifactDraft } from './unifiedTeachingArtifactLibrary';
import type { UnifiedGeometryTeachingArtifact } from './unifiedTeachingArtifact';

describe('shared v6 geometry artifact pipeline',()=>{
  it('validates all representative family fixtures with catalog objectives and a development-only edition marker',()=>{
    expect(Object.keys(geometryTeachingFixtures)).toHaveLength(6);
    for(const artifact of Object.values(geometryTeachingFixtures)){
      expect(validateUnifiedGeometryTeachingArtifact(artifact)).toEqual([]);
      const built=buildUnifiedArtifactDraft(artifact);
      expect(built.issues).toEqual([]);expect(built.draft?.artifact_schema_version).toBe('stuwy.unified-teaching.v6');
      expect(built.draft?.validation_status).toBe('technical_validated');
      expect(artifact.metadata.curriculumVersion).toBe('DEVELOPMENT-FIXTURE-ONLY');
      expect(artifact.metadata.objectiveId).toMatch(/^[0-9a-f-]{36}$/i);
      expect(artifact.metadata.learningObjective).not.toMatch(/Développement non approuvé|objectif absent/i);
    }
  });
  it('rejects degenerate and mathematically inconsistent authored content',()=>{
    const source=geometryTeachingFixtures['distance AB = 5'];
    const changed=structuredClone(source) as UnifiedGeometryTeachingArtifact;
    changed.canonicalExample.expectedResult='6';
    expect(validateUnifiedGeometryTeachingArtifact(changed)).toContain('geometry answer or invariant does not match the deterministic engine');
    const degenerate=structuredClone(source) as UnifiedGeometryTeachingArtifact;
    (degenerate.canonicalExample.activity as unknown as {points:{x:number;y:number}[]}).points=[{x:0,y:0},{x:0,y:0}];
    expect(validateUnifiedGeometryTeachingArtifact(degenerate).some(issue=>issue.includes('deterministic engine'))).toBe(true);
  });
  it('blocks identical constructions and same-result collisions; unknown originals fail closed',()=>{
    const source=geometryTeachingFixtures['distance AB = 5'];
    expect(geometryArtifactMatchesOriginal(source,'distance:(0;0)-(3;4)')).toBe(false);
    expect(geometryArtifactMatchesOriginal(source,'distance:(0;0)-(0;5)')).toBe(false); // Same result from a different construction.
    expect(geometryArtifactMatchesOriginal(source,'distance:(0;0)-(5;12)')).toBe(true);
    expect(geometryArtifactMatchesOriginal(source,'Calcule la longueur AB.')).toBe(false);
  });
});
