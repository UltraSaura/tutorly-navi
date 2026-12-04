import { supabase } from '@/integrations/supabase/client';
import {
  buildUnifiedArtifactDraft,
  isUnifiedTeachingArtifact,
  validateImportedUnifiedTeachingArtifact,
  verifyArtifactImportObjectives,
  type UnifiedArtifactLibraryMetadata,
  type UnifiedArtifactLibraryRow,
} from './unifiedTeachingArtifactImport';
export {
  buildUnifiedArtifactDraft,
  expandArtifactImportPayload,
  isUnifiedTeachingArtifact,
  prepareUnifiedArtifactImportBatch,
  validateImportedUnifiedTeachingArtifact,
  verifyArtifactImportObjectives,
} from './unifiedTeachingArtifactImport';
export type {
  ArtifactImportInput,
  ArtifactImportPreviewItem,
  UnifiedArtifactLibraryMetadata,
  UnifiedArtifactLibraryRow,
} from './unifiedTeachingArtifactImport';
import type {
  UnifiedGeometryTeachingArtifact,
  UnifiedNumericTeachingArtifact,
  UnifiedTeachingArtifact,
  UnifiedTeachingArtifactMetadata,
  UnifiedAdvancedFractionTeachingArtifact,
  VersionedUnifiedTeachingArtifact,
} from './unifiedTeachingArtifact';
import { phase7ArtifactMatchesOriginal } from './unifiedPhase7Artifact';
import { geometryArtifactMatchesOriginal } from './unifiedGeometryArtifact';
import { buildFractionAdditionEngine, parseFractionAdditionExpression } from './unifiedFractionEngine';
import { buildUnifiedNumberTask, parseUnifiedNumberExpression } from './unifiedNumberEngine';
import { buildUnifiedFractionTask, parseUnifiedFractionExpression } from './unifiedFractionOperations';

export function unifiedArtifactRowMatches(row: UnifiedArtifactLibraryRow, metadata: UnifiedArtifactLibraryMetadata, originalExpression: string) {
  if (row.artifact_kind !== 'unified_teaching' || row.validation_status !== 'approved') return false;
  if (row.country_code !== metadata.countryCode
    || row.curriculum_key !== metadata.curriculum
    || row.curriculum_version !== metadata.curriculumVersion
    || row.grade_level !== metadata.schoolLevel
    || row.language !== metadata.language
    || row.learning_objective_id !== (metadata.objectiveId ?? '')
    || row.learning_objective !== metadata.learningObjective
    || row.teaching_method !== metadata.teachingMethod
    || row.mathematical_convention !== metadata.mathematicalConvention
    || row.difficulty_band !== metadata.difficultyBand
    || row.artifact_schema_version !== (row.artifact as { schemaVersion?: string })?.schemaVersion) return false;
  const checked = validateImportedUnifiedTeachingArtifact(row.artifact);
  if (checked.issues.length || !checked.artifact) return false;
  const artifact = checked.artifact;
  const artifactMetadata = artifact.metadata;
  if (artifactMetadata.countryCode !== row.country_code || artifactMetadata.curriculum !== row.curriculum_key
    || artifactMetadata.curriculumVersion !== row.curriculum_version || artifactMetadata.schoolLevel !== row.grade_level
    || artifactMetadata.language !== row.language || (artifactMetadata.objectiveId ?? '') !== row.learning_objective_id
    || artifactMetadata.learningObjective !== row.learning_objective || artifactMetadata.teachingMethod !== row.teaching_method
    || artifactMetadata.mathematicalConvention !== row.mathematical_convention || artifactMetadata.difficultyBand !== row.difficulty_band) return false;
  const built = buildUnifiedArtifactDraft(artifact).draft;
  if (!built || built.example_signature !== row.example_signature) return false;
  const normalize = (value: string) => value.replace(/[\s,]/g, '').toLowerCase();
  if (normalize(artifact.canonicalExample.expression) === normalize(originalExpression)) return false;
  if (artifact.schemaVersion === 'stuwy.unified-teaching.v1') {
    const original = originalExpression.match(/^\s*(\d+)\s*(?:×|\*|[xX])\s*(\d+)\s*$/);
    return !original || Number(original[1]) * Number(original[2]) !== artifact.canonicalExample.left * artifact.canonicalExample.right;
  }
  if (artifact.schemaVersion === 'stuwy.unified-teaching.v2') {
    const original = parseFractionAdditionExpression(originalExpression);
    if (!original) return false;
    const example = parseFractionAdditionExpression(artifact.canonicalExample.expression);
    if (!example) return false;
    const originalResult = buildFractionAdditionEngine(original).total;
    const exampleResult = buildFractionAdditionEngine(example).total;
    return originalResult.numerator * exampleResult.denominator !== exampleResult.numerator * originalResult.denominator;
  }
  if(artifact.schemaVersion==='stuwy.unified-teaching.v4'){
    const original=parseUnifiedFractionExpression(originalExpression);if(!original)return true;
    try{return buildUnifiedFractionTask(original).result!==artifact.canonicalExample.result;}catch{return false;}
  }
  if(artifact.schemaVersion==='stuwy.unified-teaching.v5')return phase7ArtifactMatchesOriginal(artifact,originalExpression);
  if(artifact.schemaVersion==='stuwy.unified-teaching.v6')return geometryArtifactMatchesOriginal(artifact,originalExpression);
  const original = parseUnifiedNumberExpression(originalExpression);
  if (!original) return true;
  try { return buildUnifiedNumberTask(original).result !== artifact.canonicalExample.result; } catch { return false; }
}

export async function retrieveApprovedUnifiedTeachingArtifact(input: {
  learnerId: string;
  originalExpression: string;
  language: 'fr' | 'en';
  topicId?: string;
  objectiveId?: string;
}): Promise<{ artifact: UnifiedTeachingArtifact; metadata: UnifiedArtifactLibraryMetadata } | null> {
  const { data, error } = await supabase.functions.invoke('ai-chat', {
    body: {
      requestMode: 'unifiedTeachingArtifactLookup',
      language: input.language,
      learnerId: input.learnerId,
      originalExpression: input.originalExpression,
      topicId: input.topicId,
      objectiveId: input.objectiveId,
    },
  });
  if (error || !data || data.unifiedTeachingArtifactUnavailable) return null;
  const resolvedMetadata = data.resolvedMetadata as UnifiedArtifactLibraryMetadata | undefined;
  if (!resolvedMetadata || resolvedMetadata.language !== input.language) return null;
  const checked = validateImportedUnifiedTeachingArtifact(data.artifact);
  if (!checked.artifact || checked.artifact.schemaVersion !== 'stuwy.unified-teaching.v1' || checked.issues.length || !unifiedArtifactRowMatches({
    ...data.metadata,
    id: data.id,
    artifact: checked.artifact,
    artifact_kind: 'unified_teaching',
    validation_status: 'approved',
    quality_score: data.qualityScore ?? 0,
    usage_count: data.usageCount ?? 0,
  } as UnifiedArtifactLibraryRow, resolvedMetadata, input.originalExpression)) return null;
  return { artifact: checked.artifact, metadata: resolvedMetadata };
}

export type ApprovedFractionAdditionArtifact = Extract<VersionedUnifiedTeachingArtifact, { schemaVersion: 'stuwy.unified-teaching.v2' }>;

export async function retrieveApprovedUnifiedFractionAdditionArtifact(input: {
  learnerId: string;
  originalExpression: string;
  language: 'fr' | 'en';
  topicId: string;
  objectiveId?: string;
}): Promise<{ artifact: ApprovedFractionAdditionArtifact; metadata: UnifiedArtifactLibraryMetadata } | null> {
  const { data, error } = await supabase.functions.invoke('ai-chat', {
    body: {
      requestMode: 'unifiedTeachingArtifactLookup',
      language: input.language,
      learnerId: input.learnerId,
      originalExpression: input.originalExpression,
      topicId: input.topicId,
      objectiveId: input.objectiveId,
    },
  });
  if (error || !data || data.unifiedTeachingArtifactUnavailable || data.providerCalls !== 0) return null;
  const metadata = data.resolvedMetadata as UnifiedArtifactLibraryMetadata | undefined;
  if (!metadata || metadata.language !== input.language || (input.objectiveId && metadata.objectiveId !== input.objectiveId)) return null;
  const checked = validateImportedUnifiedTeachingArtifact(data.artifact);
  if (!checked.artifact || checked.artifact.schemaVersion !== 'stuwy.unified-teaching.v2' || checked.issues.length) return null;
  const row = {
    ...data.metadata,
    id: data.id,
    artifact: checked.artifact,
    artifact_kind: 'unified_teaching' as const,
    validation_status: 'approved' as const,
    quality_score: data.qualityScore ?? 0,
    usage_count: data.usageCount ?? 0,
  } as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row, metadata, input.originalExpression)
    ? { artifact: checked.artifact, metadata }
    : null;
}

/** Provider-free cache lookup for v3 numerical artifacts; student context is resolved server-side. */
export async function retrieveApprovedUnifiedNumericTeachingArtifact(input: {
  learnerId: string;
  originalExpression: string;
  language: 'fr' | 'en';
  topicId: string;
  objectiveId: string;
}): Promise<{ artifact: UnifiedNumericTeachingArtifact; metadata: UnifiedArtifactLibraryMetadata } | null> {
  const { data, error } = await supabase.functions.invoke('ai-chat', {
    body: {
      requestMode: 'unifiedNumericTeachingArtifactLookup',
      language: input.language,
      learnerId: input.learnerId,
      originalExpression: input.originalExpression,
      topicId: input.topicId,
      objectiveId: input.objectiveId,
    },
  });
  if (error || !data || data.unifiedTeachingArtifactUnavailable) return null;
  const checked = validateImportedUnifiedTeachingArtifact(data.artifact);
  if (!checked.artifact || checked.artifact.schemaVersion !== 'stuwy.unified-teaching.v3' || checked.issues.length) return null;
  const metadata = data.resolvedMetadata as UnifiedArtifactLibraryMetadata | undefined;
  if (!metadata || metadata.language !== input.language) return null;
  const row = { ...data.metadata, id: data.id, artifact: checked.artifact, artifact_kind: 'unified_teaching', validation_status: 'approved', quality_score: data.qualityScore ?? 0, usage_count: data.usageCount ?? 0 } as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row, metadata, input.originalExpression) ? { artifact: checked.artifact, metadata } : null;
}

/** Cache-only v4 fraction lookup; identity and curriculum are resolved by ai-chat. */
export async function retrieveApprovedUnifiedAdvancedFractionTeachingArtifact(input:{learnerId:string;originalExpression:string;language:'fr'|'en';topicId:string;objectiveId?:string}){
  const {data,error}=await supabase.functions.invoke('ai-chat',{body:{requestMode:'unifiedAdvancedFractionTeachingArtifactLookup',language:input.language,learnerId:input.learnerId,originalExpression:input.originalExpression,topicId:input.topicId,objectiveId:input.objectiveId}});
  if(error||!data||data.unifiedTeachingArtifactUnavailable)return null;
  const checked=validateImportedUnifiedTeachingArtifact(data.artifact);
  if(!checked.artifact||checked.artifact.schemaVersion!=='stuwy.unified-teaching.v4'||checked.issues.length)return null;
  const metadata=data.resolvedMetadata as UnifiedArtifactLibraryMetadata|undefined;if(!metadata||metadata.language!==input.language)return null;
  const row={...data.metadata,id:data.id,artifact:checked.artifact,artifact_kind:'unified_teaching',validation_status:'approved',quality_score:data.qualityScore??0,usage_count:data.usageCount??0} as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row,metadata,input.originalExpression)?{artifact:checked.artifact,metadata}:null;
}

/** Cache-only v5 lookup; the Edge Function resolves learner, curriculum and objective authorization. */
export async function retrieveApprovedUnifiedPhase7TeachingArtifact(input:{learnerId:string;originalExpression:string;language:'fr'|'en';topicId:string;objectiveId:string}){
  const {data,error}=await supabase.functions.invoke('ai-chat',{body:{requestMode:'unifiedPhase7TeachingArtifactLookup',learnerId:input.learnerId,originalExpression:input.originalExpression,language:input.language,topicId:input.topicId,objectiveId:input.objectiveId}});
  if(error||!data||data.unifiedTeachingArtifactUnavailable)return null;
  const checked=validateImportedUnifiedTeachingArtifact(data.artifact);
  if(!checked.artifact||checked.artifact.schemaVersion!=='stuwy.unified-teaching.v5'||checked.issues.length)return null;
  const metadata=data.resolvedMetadata as UnifiedArtifactLibraryMetadata|undefined;if(!metadata||metadata.language!==input.language)return null;
  const row={...data.metadata,id:data.id,artifact:checked.artifact,artifact_kind:'unified_teaching',validation_status:'approved',quality_score:data.qualityScore??0,usage_count:data.usageCount??0} as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row,metadata,input.originalExpression)?{artifact:checked.artifact,metadata}:null;
}

/** Cache-only v6 geometry lookup. Curriculum ownership is resolved and checked in ai-chat. */
export async function retrieveApprovedUnifiedGeometryTeachingArtifact(input:{learnerId:string;originalExpression:string;language:'fr'|'en';topicId:string;objectiveId:string}){
  const {data,error}=await supabase.functions.invoke('ai-chat',{body:{requestMode:'unifiedGeometryTeachingArtifactLookup',learnerId:input.learnerId,originalExpression:input.originalExpression,language:input.language,topicId:input.topicId,objectiveId:input.objectiveId}});
  if(error||!data||data.unifiedTeachingArtifactUnavailable)return null;
  const checked=validateImportedUnifiedTeachingArtifact(data.artifact);
  if(!checked.artifact||checked.artifact.schemaVersion!=='stuwy.unified-teaching.v6'||checked.issues.length)return null;
  const metadata=data.resolvedMetadata as UnifiedArtifactLibraryMetadata|undefined;if(!metadata||metadata.language!==input.language)return null;
  const row={...data.metadata,id:data.id,artifact:checked.artifact,artifact_kind:'unified_teaching',validation_status:'approved',quality_score:data.qualityScore??0,usage_count:data.usageCount??0} as UnifiedArtifactLibraryRow;
  return unifiedArtifactRowMatches(row,metadata,input.originalExpression)?{artifact:checked.artifact as UnifiedGeometryTeachingArtifact,metadata}:null;
}

export function resolveLibraryFirstExample(
  hit: { artifact: { canonicalExample: { expression: string } } } | null,
  safeFallbackExpression: string,
) {
  return hit?.artifact.canonicalExample.expression ?? safeFallbackExpression;
}

export function metadataForUnifiedArtifact(artifact: UnifiedTeachingArtifact): UnifiedArtifactLibraryMetadata {
  return { ...artifact.metadata, teachingMethod: artifact.metadata.teachingMethod, difficultyBand: artifact.metadata.difficultyBand };
}

export const __unifiedArtifactLibraryTest = { isUnifiedTeachingArtifact, validateImportedUnifiedTeachingArtifact, unifiedArtifactRowMatches };
