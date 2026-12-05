import { buildAlgebraTransformation } from '../explanation-v2/algebraTransformations.ts';
import { solveLinearRelation, solveLinearSystem, exactRationalText } from '../explanation-v2/linearRelations.ts';
import { bestDiscreteLineFit } from '../explanation-v2/math.ts';
import { quadraticExpression, quadraticRoots } from '../explanation-v2/quadraticFunction.ts';
import { InteractiveActivitySchema, type InteractiveActivitySpec } from '../explanation-v2/activityContract.ts';
import type { UnifiedPhase7TeachingArtifact, Phase7ArtifactFamily } from './unifiedTeachingArtifact.ts';

const families: Phase7ArtifactFamily[] = ['algebra','equations','inequalities','systems','coordinates','linear-functions','graph-fitting','quadratic-functions'];
const unresolved = /\b(?:undefined|null|NaN)\b|\{\{[^}]+\}\}|\$\{[^}]+\}/i;
const norm = (value: string) => value.trim().replace(/\s+/g,'').replace(/−/g,'-').replace(/²/g,'^2').toLowerCase();
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));

export function isPhase7ActivityPayload(value:unknown):value is InteractiveActivitySpec {
  return InteractiveActivitySchema.safeParse(value).success;
}

function phase7ExpressionMatchesActivity(expression:string,activity:InteractiveActivitySpec):boolean {
  const clean=(value:string)=>norm(value).replace(/[−]/g,'-');
  if(activity.kind==='algebra-transformation'||activity.kind==='linear-relation')return clean(expression)===clean(activity.expression);
  if(activity.kind==='coordinate-plane'){
    const match=expression.match(/(?:P|point|point\s+[A-Z])\s*\(?\s*(-?\d+)\s*[;,]\s*(-?\d+)\s*\)?/i);
    return Boolean(match&&Number(match[1])===activity.target.x&&Number(match[2])===activity.target.y);
  }
  if(activity.kind==='linear-function'){
    const match=expression.match(/(?:f\(x\)|y)\s*=\s*(-?\d*)\s*x\s*([+-])\s*(\d+)/i);
    return Boolean(match&&Number(match[1]||1)===activity.target.m&&Number(match[3])*(match[2]==='+'?1:-1)===activity.target.b);
  }
  if(activity.kind==='line-fit'){
    const pairs=[...expression.replace(/−/g,'-').matchAll(/\(?\s*(-?\d+(?:[.,]\d+)?)\s*;\s*(-?\d+(?:[.,]\d+)?)\s*\)?/g)];
    if(pairs.length!==activity.points.length)return false;
    return pairs.every((pair,index)=>Number(pair[1].replace(',','.'))===activity.points[index].x&&Number(pair[2].replace(',','.'))===activity.points[index].y);
  }
  if(activity.kind==='quadratic-function')return clean(expression)===clean(quadraticExpression(activity.target as { a: number; h: number; k: number }));
  if(activity.kind==='algebra-tiles'){
    const match=expression.match(/(-?\d*)\s*x\s*([+-])\s*(\d+)/i);
    if(!match)return false;
    return Number(match[1]||1)===activity.target.x&&Number(match[3])*(match[2]==='+'?1:-1)===activity.target.units;
  }
  if(activity.kind==='equation-decomposition'){
    const match=expression.match(/(-?\d*)\s*x\s*([+-])\s*(\d+)\s*=\s*(-?\d*)\s*x\s*([+-])\s*(\d+)/i);
    if(!match)return false;
    return Number(match[1]||1)===activity.a&&Number(match[3])*(match[2]==='+'?1:-1)===activity.b&&Number(match[4]||1)===(activity.d??0)&&Number(match[6])*(match[5]==='+'?1:-1)===activity.c;
  }
  return false;
}

export function phase7FamilyForActivity(activity: unknown): Phase7ArtifactFamily | null {
  if (!record(activity)) return null;
  if (activity.kind === 'algebra-transformation' || activity.kind === 'algebra-tiles') return 'algebra';
  if (activity.kind === 'linear-relation') return activity.mode === 'inequality' ? 'inequalities' : activity.mode === 'system' ? 'systems' : 'equations';
  if (activity.kind === 'equation-decomposition') return 'equations';
  if (activity.kind === 'coordinate-plane') return 'coordinates';
  if (activity.kind === 'linear-function') return 'linear-functions';
  if (activity.kind === 'line-fit') return 'graph-fitting';
  if (activity.kind === 'quadratic-function') return 'quadratic-functions';
  return null;
}

export function phase7ExpectedResult(activity: InteractiveActivitySpec): string {
  if (activity.kind === 'algebra-transformation') return buildAlgebraTransformation(activity as Parameters<typeof buildAlgebraTransformation>[0]).expectedAnswer;
  if (activity.kind === 'linear-relation') {
    if (activity.mode === 'system') {
      const solution = solveLinearSystem(activity.expression);
      return solution.kind === 'unique' ? `x=${exactRationalText(solution.x)};y=${exactRationalText(solution.y)}` : solution.kind === 'all' ? 'infinité de solutions' : 'aucune solution';
    }
    const solution = solveLinearRelation(activity.expression);
    if (solution.kind !== 'unique') return solution.kind === 'all' ? 'infinité de solutions' : 'aucune solution';
    return activity.mode === 'equation' ? exactRationalText(solution.solution) : solution.steps.at(-1)!;
  }
  if (activity.kind === 'equation-decomposition') {
    const divisor = activity.a - (activity.d ?? 0);
    const numerator = activity.c - activity.b;
    if (divisor === 0) throw new Error('equation_without_unique_solution');
    const gcd = (a:number,b:number):number => b ? gcd(b,a%b) : Math.abs(a);
    const common = gcd(numerator,divisor) || 1;
    return divisor/common === 1 ? String(numerator/common) : `${numerator/common}/${divisor/common}`;
  }
  if (activity.kind === 'coordinate-plane') return `${activity.target.x};${activity.target.y}`;
  if (activity.kind === 'linear-function') return `m=${activity.target.m};b=${activity.target.b}`;
  if (activity.kind === 'line-fit') {
    const fit = bestDiscreteLineFit(activity.points as Array<{ x: number; y: number }>);
    return `m=${fit.slope.toFixed(1)};b=${fit.intercept.toFixed(1)}`;
  }
  if (activity.kind === 'quadratic-function') {
    const roots = quadraticRoots(activity.target as { a: number; h: number; k: number }).map(value => Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6))));
    return `${quadraticExpression(activity.target as { a: number; h: number; k: number })};roots=${roots.join(',') || 'none'}`;
  }
  if (activity.kind === 'algebra-tiles') return `x=${activity.target.x};units=${activity.target.units}`;
  throw new Error('unsupported_phase7_activity');
}

export function phase7Compatibility(activity: InteractiveActivitySpec) {
  const family = phase7FamilyForActivity(activity)!;
  const teachingMethod: Record<Phase7ArtifactFamily,string> = {
    algebra: activity.kind === 'algebra-tiles' ? 'algebra-tiles-and-equivalent-transformations' : 'polynomial-term-transformation',
    equations: activity.kind === 'equation-decomposition' ? 'equality-balance-and-inverse-operations' : 'linear-relation-equivalence',
    inequalities: 'linear-inequality-equivalence-and-sign', systems: 'two-equation-system-and-intersection',
    coordinates: 'ordered-pair-coordinate-plotting', 'linear-functions': 'slope-intercept-graph-construction',
    'graph-fitting': 'least-squares-and-residual-analysis', 'quadratic-functions': 'vertex-form-graph-manipulation',
  };
  const mathematicalConvention: Record<Phase7ArtifactFamily,string> = {
    algebra: 'polynomial-integer-coefficients-degree-at-most-two', equations: 'exact-linear-equation-balance',
    inequalities: 'exact-linear-inequality-negative-division-reverses-order', systems: 'exact-two-variable-linear-systems',
    coordinates: 'cartesian-ordered-pair-x-then-y', 'linear-functions': 'affine-form-y-mx-plus-b',
    'graph-fitting': 'least-squares-residual-observed-minus-predicted', 'quadratic-functions': 'quadratic-vertex-form-a-x-minus-h-squared-plus-k',
  };
  const difficultyBand = activity.kind === 'algebra-transformation' ? `polynomial-${activity.mode}`
    : activity.kind === 'linear-relation' ? `linear-${activity.mode}`
      : activity.kind === 'equation-decomposition' ? 'linear-equation-both-sides'
        : activity.kind === 'coordinate-plane' ? 'integer-coordinate-pair'
          : activity.kind === 'linear-function' ? 'integer-affine-parameters'
            : activity.kind === 'line-fit' ? `linear-fit-${activity.points.length}-points`
              : activity.kind === 'quadratic-function' ? 'quadratic-integer-vertex-form'
                : 'algebra-tile-expression';
  return { family, teachingMethod: teachingMethod[family], mathematicalConvention: mathematicalConvention[family], difficultyBand };
}

export function validateUnifiedPhase7TeachingArtifact(value: unknown): string[] {
  if (!record(value)) return ['invalid phase 7 teaching artifact'];
  const artifact = value as unknown as UnifiedPhase7TeachingArtifact;
  const issues: string[] = [];
  if (artifact.schemaVersion !== 'stuwy.unified-teaching.v5' || artifact.authoredWith !== 'ChatGPT' || typeof artifact.artifactId !== 'string' || !artifact.artifactId.trim()) issues.push('invalid phase 7 artifact header');
  const metadata = artifact.metadata;
  if (!record(metadata)) return [...issues, 'phase 7 metadata is missing'];
  for (const key of ['countryCode','curriculum','curriculumVersion','schoolLevel','language','mathematicalConvention','teachingMethod','difficultyBand','learningObjective']) {
    if (typeof metadata[key as keyof typeof metadata] !== 'string' || !String(metadata[key as keyof typeof metadata]).trim()) issues.push(`missing metadata: ${key}`);
  }
  if (!metadata.objectiveId || !/^[0-9a-f-]{36}$/i.test(metadata.objectiveId)) issues.push('phase 7 artifact requires an authoritative curriculum objective ID');
  if (metadata.language !== 'fr' && metadata.language !== 'en') issues.push('unsupported teaching language');
  const example = artifact.canonicalExample;
  if (!record(example) || typeof example.expression !== 'string' || !example.expression.trim() || example.expression.length > 200) return [...issues, 'phase 7 canonical example is malformed'];
  const family = phase7FamilyForActivity(example.activity);
  if (!family || family !== example.family || !families.includes(example.family)) issues.push('phase 7 family does not match the existing activity kind');
  if (!isPhase7ActivityPayload(example.activity)) issues.push('phase 7 activity does not satisfy its existing interactive schema bounds');
  if (isPhase7ActivityPayload(example.activity) && !phase7ExpressionMatchesActivity(example.expression,example.activity)) issues.push('phase 7 expression is not an exact representation of the canonical activity');
  const objectiveText = typeof metadata.learningObjective === 'string' ? metadata.learningObjective : '';
  const objectiveCompatible:Record<Phase7ArtifactFamily,RegExp>={
    algebra:/(algébri|développer|factoriser|réduire|expression)/i,
    equations:/(équation|equations|solution.*premier degré)/i,
    inequalities:/(inéquation|inequality)/i,
    systems:/(système|intersection.*droites|deux équations)/i,
    coordinates:/(coordonnée|coordinates?)/i,
    'linear-functions':/(fonction affine|affine.*droite|slope.intercept)/i,
    'graph-fitting':/(nuage de points|ajustement|graphique.*points|commenter.*graphiques)/i,
    'quadratic-functions':/(x²|x\^2|fonction carré|quadratique|square function)/i,
  };
  if (family && !objectiveCompatible[family].test(objectiveText)) issues.push('curriculum objective is not semantically compatible with the Phase 7 family');
  let expected = '';
  try { if(isPhase7ActivityPayload(example.activity))expected = phase7ExpectedResult(example.activity); else issues.push('phase 7 activity is outside deterministic mathematical support'); } catch { issues.push('phase 7 activity is outside deterministic mathematical support'); }
  if (expected && example.expectedResult !== expected) issues.push('phase 7 canonical result does not match the existing deterministic engine');
  if (record(example.activity)) {
    const compatibility = phase7Compatibility(example.activity as InteractiveActivitySpec);
    if (metadata.teachingMethod !== compatibility.teachingMethod) issues.push('teaching method is incompatible with the existing activity family');
    if (metadata.mathematicalConvention !== compatibility.mathematicalConvention) issues.push('mathematical convention is incompatible with the existing activity family');
    if (metadata.difficultyBand !== compatibility.difficultyBand) issues.push('difficulty band is incompatible with the existing activity parameters');
  }
  if (example.activity.kind === 'algebra-transformation' && norm(example.expression) !== norm(example.activity.expression)) issues.push('algebra expression differs from the activity expression');
  if (example.activity.kind === 'linear-relation' && norm(example.expression) !== norm(example.activity.expression)) issues.push('relation expression differs from the activity expression');
  if (example.activity.kind === 'quadratic-function' && norm(example.expression) !== norm(quadraticExpression(example.activity.target as { a: number; h: number; k: number }))) issues.push('quadratic expression differs from the deterministic parameters');
  if (!Array.isArray(artifact.events) || artifact.events.length !== 3) return [...issues, 'phase 7 artifact requires intro, checkpoint and completion events'];
  const required: string[] = ['intro','checkpoint','completion'].map(stage => `phase7:${family}:${stage}`);
  const refs: string[] = artifact.events.map(event => event?.eventRef);
  if (new Set(refs).size !== refs.length || required.some(ref => !refs.includes(ref))) issues.push('phase 7 event references must cover the family sequence exactly');
  for (const event of artifact.events) {
    if (!event || typeof event.explanation !== 'string' || !event.explanation.trim()) { issues.push('phase 7 event explanation is required'); continue; }
    const texts = [event.explanation,event.question,...(event.hints ?? []),event.visualAid?.description,event.remediation?.incorrect,event.remediation?.afterRepeatedErrors].filter((item):item is string => typeof item === 'string');
    if (texts.some(text => unresolved.test(text))) issues.push(`${event.eventRef}: unresolved content placeholder`);
    if (!event.visualAid || typeof event.visualAid.description !== 'string' || !event.visualAid.description.trim()) issues.push(`${event.eventRef}: visual aid description is required`);
    if (event.eventRef.endsWith(':checkpoint')) {
      if (!event.question?.trim()) issues.push('phase 7 checkpoint requires an authored question');
      if (!Array.isArray(event.hints) || event.hints.length < 2) issues.push('phase 7 checkpoint requires progressive hints');
      if (!event.remediation?.incorrect?.trim() || !event.remediation.afterRepeatedErrors?.trim()) issues.push('phase 7 checkpoint requires targeted remediation and guided support');
      const expressionTokens = example.expression.toLowerCase().match(/[a-zà-ÿ]+|\d+/gi) ?? [];
      if (event.question && !expressionTokens.some(token => event.question!.toLowerCase().includes(token))) issues.push('phase 7 checkpoint question is not bound to the canonical task');
      if (expected && /^-?\d+(?:\/\d+)?$/.test(expected) && !['0','1'].includes(expected)) {
        const answerPattern = new RegExp(`(?:=\\s*|réponse(?: est)?\\s+|answer(?: is)?\\s+)${expected.replace('/','\\/')}(?![\\d/])`,'i');
        if ([event.explanation,event.question,...(event.hints ?? []),event.visualAid?.description].filter(Boolean).some(text => answerPattern.test(text!))) issues.push('phase 7 checkpoint discloses its expected answer before response');
      }
    }
  }
  return [...new Set(issues)];
}

export function phase7ArtifactMatchesOriginal(artifact: UnifiedPhase7TeachingArtifact, originalExpression: string): boolean {
  if (norm(artifact.canonicalExample.expression) === norm(originalExpression)) return false;
  const activity = artifact.canonicalExample.activity;
  try {
    if (activity.kind === 'algebra-transformation') {
      const originalResult = buildAlgebraTransformation({ ...activity, expression: originalExpression } as Parameters<typeof buildAlgebraTransformation>[0]).expectedAnswer;
      return norm(originalResult) !== norm(artifact.canonicalExample.expectedResult);
    }
    if (activity.kind === 'linear-relation' && activity.mode !== 'system') {
      return norm(phase7ExpectedResult({ ...activity, expression: originalExpression })) !== norm(artifact.canonicalExample.expectedResult);
    }
    if (activity.kind === 'linear-relation' && activity.mode === 'system') {
      return norm(phase7ExpectedResult({ ...activity, expression: originalExpression })) !== norm(artifact.canonicalExample.expectedResult);
    }
    if (activity.kind === 'quadratic-function') {
      const match = originalExpression.match(/f\(x\)\s*=\s*(-?\d*)\s*\(x\s*([+-])\s*(\d+)\)²\s*([+-])\s*(\d+)/i);
      if (!match) return false;
      const original = { a: Number(match[1] || 1), h: Number(match[2] === '+' ? -Number(match[3]) : Number(match[3])), k: Number(match[4] === '+' ? Number(match[5]) : -Number(match[5])) };
      return phase7ExpectedResult({ ...activity, target: original }) !== artifact.canonicalExample.expectedResult;
    }
    if (activity.kind === 'equation-decomposition') {
      const source = solveLinearRelation(originalExpression);
      if (source.kind !== 'unique') return false;
      return norm(exactRationalText(source.solution)) !== norm(artifact.canonicalExample.expectedResult);
    }
    if (activity.kind === 'coordinate-plane') {
      const match = originalExpression.match(/(?:P|point|point\s+[A-Z])\s*\(?\s*(-?\d+)\s*[;,]\s*(-?\d+)\s*\)?/i);
      if (!match) return false;
      return `${match[1]};${match[2]}` !== artifact.canonicalExample.expectedResult;
    }
    if (activity.kind === 'linear-function') {
      const match = originalExpression.match(/(?:f\(x\)|y)\s*=\s*(-?\d*)\s*x\s*([+-])\s*(\d+)/i);
      if (!match) return false;
      const m = Number(match[1] || 1);
      const b = Number(match[3]) * (match[2] === '+' ? 1 : -1);
      return `m=${m};b=${b}` !== artifact.canonicalExample.expectedResult;
    }
    if (activity.kind === 'line-fit') {
      const pairs = [...originalExpression.matchAll(/\(?\s*(-?\d+(?:[.,]\d+)?)\s*[;,]\s*(-?\d+(?:[.,]\d+)?)\s*\)?/g)];
      if (pairs.length < 3) return false;
      const points = pairs.map(match => ({ x: Number(match[1].replace(',','.')), y: Number(match[2].replace(',','.')) }));
      const fit = bestDiscreteLineFit(points);
      return `m=${fit.slope.toFixed(1)};b=${fit.intercept.toFixed(1)}` !== artifact.canonicalExample.expectedResult;
    }
  } catch { return false; }
  // For graph/coordinate activities an unparseable original task is not safe to compare.
  return false;
}

export function isCompatibleApprovedPhase7Row(row:Record<string,unknown>,resolved:Record<string,string>,originalExpression:string):boolean {
  const artifact=row.artifact as UnifiedPhase7TeachingArtifact|undefined;
  if(row.artifact_kind!=='unified_teaching'||row.validation_status!=='approved'||row.artifact_schema_version!=='stuwy.unified-teaching.v5'||!artifact||artifact.schemaVersion!=='stuwy.unified-teaching.v5')return false;
  const example=artifact.canonicalExample,activity=example?.activity;
  if(!example||!isPhase7ActivityPayload(activity)||phase7FamilyForActivity(activity)!==example.family||row.exercise_family!==example.family||validateUnifiedPhase7TeachingArtifact(artifact).length)return false;
  const compatibility=phase7Compatibility(activity),metadata=artifact.metadata;
  if(metadata.countryCode!==resolved.countryCode||metadata.curriculum!==resolved.curriculum||metadata.curriculumVersion!==resolved.curriculumVersion||metadata.schoolLevel!==resolved.schoolLevel||metadata.language!==resolved.language||metadata.objectiveId!==resolved.objectiveId||metadata.learningObjective!==resolved.learningObjective)return false;
  if(row.country_code!==metadata.countryCode||row.curriculum_key!==metadata.curriculum||row.curriculum_version!==metadata.curriculumVersion||row.grade_level!==metadata.schoolLevel||row.language!==metadata.language||row.learning_objective_id!==metadata.objectiveId||row.learning_objective!==metadata.learningObjective)return false;
  if(metadata.teachingMethod!==compatibility.teachingMethod||row.teaching_method!==compatibility.teachingMethod||metadata.mathematicalConvention!==compatibility.mathematicalConvention||row.mathematical_convention!==compatibility.mathematicalConvention||metadata.difficultyBand!==compatibility.difficultyBand||row.difficulty_band!==compatibility.difficultyBand)return false;
  const signature=`phase7-v5:${example.family}:${example.expression.trim().replace(/\s+/g,'').toLowerCase()}`;
  return row.example_signature===signature&&phase7ArtifactMatchesOriginal(artifact,originalExpression);
}
