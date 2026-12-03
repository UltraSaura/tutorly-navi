import { InteractiveActivitySchema, type GeometryInteractionSpec } from '@/features/explanation-v2/activityContract';
import type { UnifiedGeometryTeachingArtifact, GeometryArtifactFamily } from './unifiedTeachingArtifact';
import { calculateGeometry, type GeometryTask } from './unifiedGeometryEngine';

const families: GeometryArtifactFamily[]=['geometry-fundamentals','geometry-measurement','geometry-spatial','geometry-transformations','geometry-theorems'];
const unresolved=/\b(?:undefined|null|NaN)\b|\{\{[^}]+\}\}|\$\{[^}]+\}/i;
const norm=(value:string)=>value.toLowerCase().replace(/[\s,]/g,'').replace(/−/g,'-');
const familyFor=(task:string):GeometryArtifactFamily|null=>{
  if(['distance','angle','classify-triangle','classify-quadrilateral','line-relation','circle-diameter','circle-radius','construction-check'].includes(task))return 'geometry-fundamentals';
  if(['perimeter','polygon-area','composite-area','circle-circumference','circle-area'].includes(task))return 'geometry-measurement';
  if(['prism-volume','prism-surface-area','net-face-count'].includes(task))return 'geometry-spatial';
  if(['reflect-axis','central-symmetry','translate','rotate-quarter-turn','homothety','similarity-ratio'].includes(task))return 'geometry-transformations';
  if(['pythagoras','pythagoras-converse','thales','thales-converse','right-triangle-trigonometry','coordinate-proof','proof-step'].includes(task))return 'geometry-theorems';
  return null;
};
export function validateUnifiedGeometryTeachingArtifact(value:unknown):string[]{
  if(!value||typeof value!=='object'||Array.isArray(value))return ['invalid geometry teaching artifact'];
  const a=value as UnifiedGeometryTeachingArtifact, issues:string[]=[];
  if(a.schemaVersion!=='stuwy.unified-teaching.v6'||a.authoredWith!=='ChatGPT'||typeof a.artifactId!=='string'||!a.artifactId.trim())issues.push('invalid geometry artifact header');
  const m=a.metadata;
  for(const key of ['countryCode','curriculum','curriculumVersion','schoolLevel','language','mathematicalConvention','teachingMethod','difficultyBand','learningObjective'] as const)if(typeof m?.[key]!=='string'||!m[key].trim())issues.push(`missing metadata: ${key}`);
  if(!m?.objectiveId||!/^[0-9a-f-]{36}$/i.test(m.objectiveId))issues.push('geometry artifact requires an authoritative curriculum objective ID');
  if(m?.language!=='fr'&&m?.language!=='en')issues.push('unsupported geometry language');
  const c=a.canonicalExample;
  if(!c||typeof c.expression!=='string'||!c.expression.trim()||!families.includes(c.family))return [...issues,'malformed geometry canonical example'];
  const parsed=InteractiveActivitySchema.safeParse(c.activity);
  if(!parsed.success||parsed.data.kind!=='geometry-interaction')issues.push('geometry activity does not satisfy the shared interactive contract');
  if(parsed.success&&parsed.data.kind==='geometry-interaction'){
    const activity=parsed.data as unknown as GeometryInteractionSpec;
    if(activity.task!==c.task||familyFor(c.task)!==c.family)issues.push('geometry family or task does not match the activity');
    const result=calculateGeometry({kind:activity.task,points:activity.points,dimensions:activity.dimensions,axisX:activity.axisX,vector:activity.vector,center:activity.center,scale:activity.scale,ratio:activity.ratio,relation:activity.relation,angleVertexIndex:activity.angleVertexIndex,claim:activity.claim});
    if(!result||result.answer!==c.expectedResult)issues.push('geometry answer or invariant does not match the deterministic engine');
    if(!activity.accessiblePrompt.trim())issues.push('geometry activity requires an accessible authored prompt');
    if(!activity.objective_ids?.includes(m.objectiveId??''))issues.push('activity objective ID must match the authoritative artifact objective');
    const expectedMethod=`geometry-${c.task}-reasoning`,expectedConvention='exact-coordinates-and-explicit-approximation-tolerance';
    if(m.teachingMethod!==expectedMethod)issues.push('geometry teaching method does not match the deterministic task');
    if(m.mathematicalConvention!==expectedConvention)issues.push('geometry mathematical convention must declare exact coordinates and approximation tolerance');
    if(m.difficultyBand!==`geometry-${c.family}-${m.schoolLevel.toLowerCase()}`)issues.push('geometry difficulty band does not match the family and school level');
  }
  const refs=[`geometry:${c.family}:intro`,`geometry:${c.family}:checkpoint`,`geometry:${c.family}:completion`];
  if(!Array.isArray(a.events)||a.events.length!==3||new Set(a.events.map(e=>e.eventRef)).size!==3||refs.some(ref=>!a.events.some(e=>e.eventRef===ref)))issues.push('geometry artifact requires exactly one intro, checkpoint and completion event');
  for(const event of a.events??[]){
    const texts=[event.explanation,event.question,...(event.hints??[]),event.visualAid?.description,event.remediation?.incorrect,event.remediation?.afterRepeatedErrors].filter((x):x is string=>typeof x==='string');
    if(!event.explanation?.trim()||texts.some(text=>unresolved.test(text)))issues.push(`${event.eventRef}: missing or unresolved authored text`);
    if(!event.visualAid?.description?.trim())issues.push(`${event.eventRef}: visual aid description required`);
    if(event.eventRef.endsWith(':checkpoint')){
      if(!event.question?.trim()||!/(?:\?|combien|pourquoi|quelle|quel|how|what|which|why)/i.test(event.question))issues.push('geometry checkpoint needs a meaningful question');
      if(!Array.isArray(event.hints)||event.hints.length<2)issues.push('geometry checkpoint requires progressive hints');
      if(!event.remediation?.incorrect?.trim()||!event.remediation.afterRepeatedErrors?.trim())issues.push('geometry checkpoint requires targeted feedback and demonstration guidance');
    }
  }
  const intro=a.events?.find(e=>e.eventRef.endsWith(':intro'));
  const checkpoint=a.events?.find(e=>e.eventRef.endsWith(':checkpoint'));
  if(intro&&checkpoint&&norm(intro.explanation).includes(norm(c.expectedResult)))issues.push('intro leaks the answer before the checkpoint');
  return [...new Set(issues)];
}

/** Geometry collision checks compare canonical invariant signatures when homework uses the supported explicit task syntax. */
export function geometryCanonicalSignature(expression:string):string|null{
  const normalized=norm(expression);
  const match=normalized.match(/^(distance|angle|perimeter|aire|area|volume|surface-area|circumference|circonference|net-face-count|reflect-axis|central-symmetry|translate|rotate-quarter-turn|homothety|pythagoras|pythagoras-converse|thales|thales-converse|proof-step)[:=](.+)$/);
  return match?`${match[1]}:${match[2]}`:null;
}
function parseGeometryExpression(expression:string):GeometryTask|null{
  const coord='\\((-?\\d+)[;,](-?\\d+)\\)';
  let match=expression.trim().match(new RegExp(`^distance:${coord}-${coord}$`,'i'));
  if(match)return {kind:'distance',points:[{x:Number(match[1]),y:Number(match[2])},{x:Number(match[3]),y:Number(match[4])}]};
  match=expression.trim().match(/^volume:(\d+(?:\.\d+)?)[x×](\d+(?:\.\d+)?)[x×](\d+(?:\.\d+)?)$/i);
  if(match)return {kind:'prism-volume',points:[],dimensions:[Number(match[1]),Number(match[2]),Number(match[3])]};
  match=expression.trim().match(/^net-face-count:(\d+)$/i);
  if(match)return {kind:'net-face-count',points:[],dimensions:[Number(match[1])]};
  match=expression.trim().match(/^(area|perimeter):rectangle\((\d+(?:\.\d+)?),(\d+(?:\.\d+)?)\)$/i);
  if(match){const w=Number(match[2]),h=Number(match[3]);return{kind:match[1].toLowerCase()==='area'?'polygon-area':'perimeter',points:[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]};}
  match=expression.trim().match(/^(circle-area|circumference):r=(\d+(?:\.\d+)?)$/i);
  if(match)return{kind:match[1].toLowerCase()==='circle-area'?'circle-area':'circle-circumference',points:[],dimensions:[Number(match[2])]};
  match=expression.trim().match(/^pythagoras:(\d+),(\d+),(\d+)$/i);
  if(match){const [a,b]=match.slice(1).map(Number).sort((x,y)=>x-y);return {kind:'pythagoras',points:[{x:0,y:0},{x:a,y:0},{x:0,y:b}]};}
  match=expression.trim().match(/^pythagoras-converse:(\d+),(\d+),(\d+)$/i);
  if(match){const [a,b]=match.slice(1).map(Number).sort((x,y)=>x-y);return {kind:'pythagoras-converse',points:[{x:0,y:0},{x:a,y:0},{x:0,y:b}]};}
  return null;
}
export function geometryArtifactMatchesOriginal(artifact:UnifiedGeometryTeachingArtifact,original:string):boolean{
  const canonical=geometryCanonicalSignature(artifact.canonicalExample.expression),source=geometryCanonicalSignature(original);
  if(!canonical||!source)return false;
  if(canonical===source)return false;
  const originalTask=parseGeometryExpression(original);
  if(!originalTask)return false;
  const originalResult=calculateGeometry(originalTask);
  const activity=artifact.canonicalExample.activity as GeometryInteractionSpec;
  const canonicalResult=calculateGeometry({kind:artifact.canonicalExample.task,points:activity.points,dimensions:activity.dimensions,axisX:activity.axisX,vector:activity.vector,center:activity.center,scale:activity.scale,ratio:activity.ratio,relation:activity.relation,angleVertexIndex:activity.angleVertexIndex,claim:activity.claim});
  if(!originalResult||!canonicalResult)return false;
  if(originalResult.answer===canonicalResult.answer||originalResult.invariant===canonicalResult.invariant)return false;
  return true;
}
export function geometryArtifactFamilyForTask(task:string){return familyFor(task);}

export function isCompatibleApprovedGeometryRow(row:Record<string,unknown>,resolved:Record<string,string>,original:string):boolean{
  const a=row.artifact as UnifiedGeometryTeachingArtifact|undefined;
  if(row.artifact_kind!=='unified_teaching'||row.validation_status!=='approved'||row.artifact_schema_version!=='stuwy.unified-teaching.v6'||!a||a.schemaVersion!=='stuwy.unified-teaching.v6')return false;
  const c=a.canonicalExample;
  if(!c||familyFor(c.task)!==c.family||row.exercise_family!==c.family||validateUnifiedGeometryTeachingArtifact(a).length)return false;
  const m=a.metadata;
  for(const [rowKey,metaKey] of [['country_code','countryCode'],['curriculum_key','curriculum'],['curriculum_version','curriculumVersion'],['grade_level','schoolLevel'],['language','language'],['learning_objective_id','objectiveId'],['learning_objective','learningObjective'],['teaching_method','teachingMethod'],['mathematical_convention','mathematicalConvention'],['difficulty_band','difficultyBand']] as const){
    if(row[rowKey]!==m[metaKey]||resolved[metaKey]!==m[metaKey])return false;
  }
  if(c.task!==(c.activity as GeometryInteractionSpec).task||geometryCanonicalSignature(c.expression)===geometryCanonicalSignature(original))return false;
  return geometryArtifactMatchesOriginal(a,original)&&row.example_signature===`geometry-v6:${c.family}:${norm(c.expression)}`;
}
