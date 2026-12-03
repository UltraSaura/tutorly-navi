import type { MultiplicationEngineResult, MultiplicationDigitStep } from '@/utils/unifiedMultiplicationEngine';
import { buildFractionAdditionEngine, fractionExpression, type FractionAdditionInput, type FractionOperand } from './unifiedFractionEngine';
import { buildUnifiedNumberTask, type NumberTaskKind } from './unifiedNumberEngine';
import { buildUnifiedFractionTask, type FractionOperation } from './unifiedFractionOperations';
import type { InteractiveActivitySpec } from '@/features/explanation-v2/activityContract';
import type { GeometryTaskKind } from './unifiedGeometryEngine';

export interface UnifiedTeachingArtifactMetadata {
  countryCode: string;
  curriculum: string;
  curriculumVersion: string;
  schoolLevel: string;
  language: 'fr' | 'en';
  mathematicalConvention: string;
  teachingMethod: string;
  difficultyBand: string;
  objectiveId?: string | null;
  learningObjective: string;
}

export interface UnifiedTeachingArtifactEvent {
  eventRef: string;
  explanation: string;
  question?: string;
  hints?: string[];
  visualAid?: { kind: 'description' | 'array' | 'place-value'; description: string };
  remediation?: {
    incorrect: string;
    tooLow?: string;
    tooHigh?: string;
    afterRepeatedErrors?: string;
  };
}

export interface UnifiedTeachingArtifact {
  schemaVersion: 'stuwy.unified-teaching.v1';
  artifactId: string;
  authoredWith: 'ChatGPT';
  metadata: UnifiedTeachingArtifactMetadata;
  canonicalExample: { operation: 'multiplication'; expression: string; left: number; right: number };
  events: UnifiedTeachingArtifactEvent[];
}

/** Additive v2 shape for fraction lessons; v1 multiplication artifacts remain unchanged. */
export interface UnifiedFractionTeachingArtifact {
  schemaVersion: 'stuwy.unified-teaching.v2';
  artifactId: string;
  authoredWith: 'ChatGPT';
  metadata: UnifiedTeachingArtifactMetadata;
  canonicalExample: {
    operation: 'fraction-addition';
    expression: string;
    left: FractionOperand;
    right: FractionOperand;
    targetDenominator: number;
  };
  events: UnifiedTeachingArtifactEvent[];
}

/** v3 adds exact decimal, percentage, and proportionality tasks to the shared library. */
export interface UnifiedNumericTeachingArtifact {
  schemaVersion: 'stuwy.unified-teaching.v3';
  artifactId: string;
  authoredWith: 'ChatGPT';
  metadata: UnifiedTeachingArtifactMetadata;
  canonicalExample: { operation: NumberTaskKind; expression: string; values: string[]; result: string };
  events: UnifiedTeachingArtifactEvent[];
}

/** v4 extends the shared library with deterministic fraction task operations. */
export interface UnifiedAdvancedFractionTeachingArtifact {
  schemaVersion: 'stuwy.unified-teaching.v4';
  artifactId: string;
  authoredWith: 'ChatGPT';
  metadata: UnifiedTeachingArtifactMetadata;
  canonicalExample: { operation: FractionOperation; expression: string; values: number[]; result: string; expectedAnswer: string };
  events: UnifiedTeachingArtifactEvent[];
}

/** v5 stores one validated existing Phase 7 activity plus authored, stage-bound teaching content. */
export type Phase7ArtifactFamily = 'algebra' | 'equations' | 'inequalities' | 'systems' | 'coordinates' | 'linear-functions' | 'graph-fitting' | 'quadratic-functions';
export interface UnifiedPhase7TeachingArtifact {
  schemaVersion: 'stuwy.unified-teaching.v5';
  artifactId: string;
  authoredWith: 'ChatGPT';
  metadata: UnifiedTeachingArtifactMetadata;
  canonicalExample: { family: Phase7ArtifactFamily; expression: string; expectedResult: string; activity: InteractiveActivitySpec };
  events: Array<UnifiedTeachingArtifactEvent & { eventRef: `phase7:${Phase7ArtifactFamily}:intro` | `phase7:${Phase7ArtifactFamily}:checkpoint` | `phase7:${Phase7ArtifactFamily}:completion` }>;
}

export type GeometryArtifactFamily = 'geometry-fundamentals'|'geometry-measurement'|'geometry-spatial'|'geometry-transformations'|'geometry-theorems';
/** v6 adds geometry to the existing shared library and learner activity host. */
export interface UnifiedGeometryTeachingArtifact {
  schemaVersion: 'stuwy.unified-teaching.v6';
  artifactId: string;
  authoredWith: 'ChatGPT';
  metadata: UnifiedTeachingArtifactMetadata;
  canonicalExample: { family: GeometryArtifactFamily; task: GeometryTaskKind; expression: string; expectedResult: string; activity: InteractiveActivitySpec };
  events: Array<UnifiedTeachingArtifactEvent & { eventRef: `geometry:${GeometryArtifactFamily}:intro`|`geometry:${GeometryArtifactFamily}:checkpoint`|`geometry:${GeometryArtifactFamily}:completion` }>;
}

export type VersionedUnifiedTeachingArtifact = UnifiedTeachingArtifact | UnifiedFractionTeachingArtifact | UnifiedNumericTeachingArtifact | UnifiedAdvancedFractionTeachingArtifact | UnifiedPhase7TeachingArtifact | UnifiedGeometryTeachingArtifact;

const unresolvedText = /\b(?:undefined|null|NaN)\b|\{\{[^}]+\}\}|\$\{[^}]+\}|<\s*(?:[^>]+)\s*>/i;
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function allRequiredEventRefs(engine: MultiplicationEngineResult) {
  return [
    'intro',
    ...engine.digitSteps.map((step) => multiplicationDigitEventRef(step)),
    ...(engine.multiplierDigits.length > 1 ? engine.additionSteps.map((step) => `multiplication:sum:column${step.column}`) : []),
    'complete',
  ];
}

export function multiplicationDigitEventRef(step: Pick<MultiplicationDigitStep, 'row' | 'multiplicandColumn'>) {
  return `multiplication:digit:row${step.row}:column${step.multiplicandColumn}`;
}

function textFields(event: UnifiedTeachingArtifactEvent) {
  return [event.explanation, event.question, ...(event.hints ?? []), event.visualAid?.description,
    event.remediation?.incorrect, event.remediation?.tooLow, event.remediation?.tooHigh,
    event.remediation?.afterRepeatedErrors].filter((value): value is string => typeof value === 'string');
}

export function validateUnifiedTeachingArtifact(
  artifact: UnifiedTeachingArtifact,
  engine: MultiplicationEngineResult,
  canonicalExpression: string,
): string[] {
  const issues: string[] = [];
  const metadata = artifact.metadata;
  if (artifact.schemaVersion !== 'stuwy.unified-teaching.v1') issues.push('unsupported schema version');
  if (!artifact.artifactId.trim() || artifact.authoredWith !== 'ChatGPT') issues.push('missing authoring identity');
  if (artifact.canonicalExample.operation !== 'multiplication' || artifact.canonicalExample.expression !== canonicalExpression ||
      artifact.canonicalExample.left !== engine.multiplicand || artifact.canonicalExample.right !== engine.multiplier) {
    issues.push('canonical example does not match the deterministic engine');
  }
  for (const [field, value] of Object.entries(metadata)) {
    if (field === 'objectiveId' && value == null) continue;
    if (typeof value !== 'string' || value.trim().length === 0) issues.push(`missing metadata: ${field}`);
  }

  const references = artifact.events.map((event) => event.eventRef);
  if (new Set(references).size !== references.length) issues.push('duplicate event reference');
  const requiredReferences = allRequiredEventRefs(engine);
  if (requiredReferences.some((reference) => !references.includes(reference))) issues.push('artifact does not cover the complete engine event sequence');
  if (references.some((reference) => !requiredReferences.includes(reference))) issues.push('artifact references an unknown engine event');

  for (const event of artifact.events) {
    if (!event.explanation.trim()) issues.push(`${event.eventRef}: missing explanation`);
    if (textFields(event).some((text) => unresolvedText.test(text))) issues.push(`${event.eventRef}: unresolved placeholder or invalid number`);
    const digitStep = engine.digitSteps.find((step) => multiplicationDigitEventRef(step) === event.eventRef);
    if (!digitStep) continue;

    const formula = `${digitStep.multiplicandDigit} × ${digitStep.multiplierDigit}`;
    if (!event.explanation.includes(formula)) issues.push(`${event.eventRef}: explanation does not identify the active multiplication`);
    if (digitStep.incomingCarry > 0) {
      const digitProduct = digitStep.multiplicandDigit * digitStep.multiplierDigit;
      const multiplicationIndex = event.explanation.indexOf(formula);
      const additionIndex = event.explanation.indexOf(`${digitProduct} + ${digitStep.incomingCarry}`);
      const orderCueIndex = event.explanation.search(/\b(?:puis|ensuite|after|then)\b/i);
      if (additionIndex < 0 || multiplicationIndex < 0 || orderCueIndex < multiplicationIndex || orderCueIndex > additionIndex ||
          !event.explanation.includes(`= ${digitStep.intermediate}`)) {
        issues.push(`${event.eventRef}: incoming carry must be added after the digit multiplication`);
      }
    }
    if (digitStep.outgoingCarry > 0) {
      const checkpointWithoutAnswer = digitStep.multiplicandColumn === 0;
      const explainsCarry = /report|retenue/i.test(event.explanation) &&
        (checkpointWithoutAnswer || event.explanation.includes(String(digitStep.outgoingCarry)));
      if (!explainsCarry) {
        issues.push(`${event.eventRef}: outgoing carry is not explained`);
      }
      const nextPlace = ['dizaine', 'centaine', 'millier', 'dizaine de millier'][digitStep.carryPosition - 1];
      if (metadata.language === 'fr' && nextPlace && !event.explanation.toLowerCase().includes(nextPlace)) {
        issues.push(`${event.eventRef}: carry place value is not explained`);
      }
    }
    if (digitStep.multiplicandColumn === 0) {
      if (!event.question || !event.question.includes(formula)) issues.push(`${event.eventRef}: checkpoint question is not tied to the active digits`);
      const disclosedAnswer = new RegExp(`(?:=\\s*${digitStep.intermediate}\\b|\\b${digitStep.intermediate}\\b)`);
      const stepResults = [
        new RegExp(`(?:écris|inscris|note)\\s+(?:(?:le|la)\\s+)?(?:chiffre(?:\\s+des?\\s+\\w+)?)?\\s*${digitStep.writtenDigit}\\b`, 'i'),
        ...(digitStep.outgoingCarry > 0 ? [new RegExp(`(?:reporte|reporter|retenue)\\s+(?:la\\s+)?${digitStep.outgoingCarry}\\b`, 'i')] : []),
      ];
      if (textFields(event).some((text) => disclosedAnswer.test(text) || stepResults.some((pattern) => pattern.test(text)))) issues.push(`${event.eventRef}: checkpoint answer is disclosed before a response`);
    } else if (event.question) {
      issues.push(`${event.eventRef}: an unconfigured checkpoint would interrupt the established sequence`);
    }
  }

  return [...new Set(issues)];
}

export function getUnifiedTeachingArtifactEvent(artifact: UnifiedTeachingArtifact, eventRef: string) {
  return artifact.events.find((event) => event.eventRef === eventRef) ?? null;
}

export function validateUnifiedFractionTeachingArtifact(artifact: UnifiedFractionTeachingArtifact, input?: FractionAdditionInput): string[] {
  if (!artifact || typeof artifact !== 'object') return ['invalid versioned fraction artifact'];
  const issues: string[] = [];
  if (artifact.schemaVersion !== 'stuwy.unified-teaching.v2' || artifact.authoredWith !== 'ChatGPT' || typeof artifact.artifactId !== 'string' || !artifact.artifactId.trim()) {
    issues.push('invalid versioned fraction artifact header');
  }
  if (!artifact.metadata || typeof artifact.metadata !== 'object') return [...issues, 'fraction artifact metadata is missing'];
  if (!artifact.canonicalExample || typeof artifact.canonicalExample !== 'object') return [...issues, 'fraction canonical example is missing'];
  if (!Array.isArray(artifact.events)) return [...issues, 'fraction artifact events are missing'];
  if (artifact.events.some(event => !event || typeof event !== 'object' || typeof event.eventRef !== 'string' || typeof event.explanation !== 'string')) {
    return [...issues, 'fraction artifact contains a malformed event'];
  }
  const canonical = artifact.canonicalExample;
  for (const [field, value] of Object.entries(artifact.metadata ?? {})) {
    if (field === 'objectiveId' && value == null) continue;
    if (typeof value !== 'string' || value.trim().length === 0) issues.push(`missing metadata: ${field}`);
  }
  if (!artifact.metadata?.objectiveId) issues.push('fraction artifact requires an authoritative curriculum objective ID');
  const canonicalInput = { left: canonical.left, right: canonical.right, targetDenominator: canonical.targetDenominator };
  let engine;
  try { engine = buildFractionAdditionEngine(canonicalInput); } catch { return [...issues, 'fraction example is outside deterministic support']; }
  const expectedExpression = fractionExpression(canonicalInput);
  if (canonical.operation !== 'fraction-addition' || canonical.expression !== expectedExpression) {
    issues.push('fraction expression does not match canonical operands');
  }
  if (input && fractionExpression(input) !== expectedExpression) issues.push('fraction artifact does not match the selected similar example');
  const expectedRefs: string[] = engine.steps.map(step => step.ref);
  const refs: string[] = artifact.events.map(event => event.eventRef);
  if (new Set(refs).size !== refs.length) issues.push('duplicate fraction event reference');
  if (expectedRefs.some(ref => !refs.includes(ref)) || refs.some(ref => !expectedRefs.includes(ref))) {
    issues.push('fraction artifact must cover the deterministic event sequence exactly');
  }
  const expectedNumbers: Record<string, string[]> = {
    'fraction:intro': [canonical.left.numerator + '/' + canonical.left.denominator, canonical.right.numerator + '/' + canonical.right.denominator],
    'fraction:equivalence': [canonical.right.numerator + '/' + canonical.right.denominator],
    'fraction:addition': [engine.leftEquivalent.numerator + '/' + engine.leftEquivalent.denominator, engine.rightEquivalent.numerator + '/' + engine.rightEquivalent.denominator],
    'fraction:complete': [engine.resultExpression],
  };
  for (const event of artifact.events) {
    if (!event.explanation.trim()) issues.push(`${event.eventRef}: missing teacher explanation`);
    if (textFields(event).some(text => unresolvedText.test(text))) issues.push(`${event.eventRef}: unresolved explanation value`);
    const numbers = expectedNumbers[event.eventRef] ?? [];
    const combined = textFields(event).join(' ');
    if (numbers.some(value => !combined.includes(value))) issues.push(`${event.eventRef}: explanation is not bound to the deterministic fraction values`);
    if (event.eventRef === 'fraction:equivalence' && !event.question) issues.push('fraction equivalence checkpoint question is required');
    if (event.eventRef === 'fraction:addition' && !event.question) issues.push('fraction addition checkpoint question is required');
    if (event.eventRef === 'fraction:equivalence') {
      const preAnswerContent = [event.explanation, event.question, event.visualAid?.description ?? '', event.remediation?.incorrect ?? ''].join(' ');
      const answer = engine.rightEquivalent.numerator;
      const answerLeak = new RegExp(`(?:\\b${answer}\\s*\\/\\s*${engine.rightEquivalent.denominator}\\b|\\b${answer}\\s+(?:quarts?|parts?|quarters?)\\b)`, 'i');
      if (answerLeak.test(preAnswerContent)) issues.push('fraction equivalence checkpoint answer is disclosed before a response');
    }
  }
  return [...new Set(issues)];
}

export function getVersionedUnifiedTeachingArtifactEvent(artifact: VersionedUnifiedTeachingArtifact, eventRef: string) {
  return artifact.events.find(event => event.eventRef === eventRef) ?? null;
}

export function validateUnifiedNumericTeachingArtifact(artifact: UnifiedNumericTeachingArtifact): string[] {
  if (!artifact || typeof artifact !== 'object') return ['invalid versioned numeric artifact'];
  const issues: string[] = [];
  if (artifact.schemaVersion !== 'stuwy.unified-teaching.v3' || artifact.authoredWith !== 'ChatGPT' || typeof artifact.artifactId !== 'string' || !artifact.artifactId.trim()) issues.push('invalid versioned numeric artifact header');
  if (!artifact.metadata || typeof artifact.metadata !== 'object') return [...issues, 'numeric artifact metadata is missing'];
  for (const [field, value] of Object.entries(artifact.metadata)) {
    if (field === 'objectiveId' && value == null) continue;
    if (typeof value !== 'string' || !value.trim()) issues.push(`missing metadata: ${field}`);
  }
  if (!artifact.metadata.objectiveId) issues.push('numeric artifact requires an authoritative curriculum objective ID');
  const canonical = artifact.canonicalExample;
  if (!canonical || typeof canonical !== 'object' || !Array.isArray(canonical.values) || canonical.values.some(value => typeof value !== 'string')) return [...issues, 'numeric canonical example is malformed'];
  if (!Array.isArray(artifact.events) || artifact.events.some(event => !event || typeof event !== 'object' || typeof event.eventRef !== 'string' || typeof event.explanation !== 'string')) return [...issues, 'numeric artifact contains a malformed event'];
  let task;
  try { task = buildUnifiedNumberTask({ kind: canonical.operation, values: canonical.values, expression: canonical.expression }); }
  catch { return [...issues, 'numeric example is outside deterministic support']; }
  if (canonical.expression !== task.expression || canonical.result !== task.result) issues.push('numeric expression or result does not match exact deterministic arithmetic');
  const required = task.steps.map(step => step.ref);
  const refs = artifact.events.map(event => event.eventRef);
  if (new Set(refs).size !== refs.length) issues.push('duplicate numeric event reference');
  if (required.some(ref => !refs.includes(ref)) || refs.some(ref => !required.includes(ref))) issues.push('numeric artifact must cover the deterministic teaching sequence exactly');
  for (const event of artifact.events) {
    const expectedStep = task.steps.find(step => step.ref === event.eventRef);
    if (!expectedStep) continue;
    if (!event.explanation.trim()) issues.push(`${event.eventRef}: missing teacher explanation`);
    if (textFields(event).some(text => unresolvedText.test(text))) issues.push(`${event.eventRef}: unresolved explanation value`);
    if (event.eventRef === 'number:checkpoint') {
      if (!event.question?.trim()) issues.push(`${event.eventRef}: checkpoint question is required`);
      const expected = expectedStep.expectedAnswer;
      const preAnswer = [...textFields(event)].filter(text => text !== event.remediation?.afterRepeatedErrors).join(' ');
      const expectedIsAnOperand = canonical.values.some(value => value === expected);
      if (expected && !expectedIsAnOperand && new RegExp(`(?:=\\s*${escapeRegex(expected)}\\b|\\b${escapeRegex(expected)}\\b)`).test(preAnswer)) issues.push(`${event.eventRef}: checkpoint answer is disclosed before a response`);
    }
  }
  const authoredContent = artifact.events.map(event => textFields(event).join(' ')).join(' ');
  if (!canonical.values.some(value => authoredContent.includes(value))) issues.push('authored teaching content is not bound to the canonical example');
  return [...new Set(issues)];
}

export function validateUnifiedAdvancedFractionTeachingArtifact(artifact: UnifiedAdvancedFractionTeachingArtifact): string[] {
  if (!artifact || typeof artifact !== 'object') return ['invalid versioned advanced fraction artifact'];
  const issues: string[]=[];
  if(artifact.schemaVersion!=='stuwy.unified-teaching.v4'||artifact.authoredWith!=='ChatGPT'||typeof artifact.artifactId!=='string'||!artifact.artifactId.trim())issues.push('invalid versioned advanced fraction artifact header');
  if(!artifact.metadata||typeof artifact.metadata!=='object')return [...issues,'advanced fraction metadata is missing'];
  for(const [field,value] of Object.entries(artifact.metadata)){if(field==='objectiveId'&&value==null)continue;if(typeof value!=='string'||!value.trim())issues.push(`missing metadata: ${field}`);}
  if(!artifact.metadata.objectiveId)issues.push('advanced fraction artifact requires an authoritative curriculum objective ID');
  const canonical=artifact.canonicalExample;
  if(!canonical||typeof canonical!=='object'||!Array.isArray(canonical.values)||canonical.values.some(n=>!Number.isSafeInteger(n)))return [...issues,'advanced fraction canonical example is malformed'];
  if(!Array.isArray(artifact.events)||artifact.events.some(event=>!event||typeof event!=='object'||typeof event.eventRef!=='string'||typeof event.explanation!=='string'))return [...issues,'advanced fraction artifact contains a malformed event'];
  let task;
  try{task=buildUnifiedFractionTask({operation:canonical.operation,values:canonical.values,expression:canonical.expression});}catch{return [...issues,'advanced fraction example is outside deterministic support'];}
  if(task.expression!==canonical.expression||task.result!==canonical.result||task.expectedAnswer!==canonical.expectedAnswer)issues.push('advanced fraction canonical result or checkpoint does not match exact deterministic math');
  const required=task.steps.map(step=>step.ref),refs=artifact.events.map(event=>event.eventRef);
  if(new Set(refs).size!==refs.length)issues.push('duplicate advanced fraction event reference');
  if(required.some(ref=>!refs.includes(ref))||refs.some(ref=>!required.includes(ref)))issues.push('advanced fraction artifact must cover the deterministic sequence exactly');
  for(const event of artifact.events){
    const text=[event.explanation,event.question,...(event.hints??[]),event.visualAid?.description,event.remediation?.incorrect,event.remediation?.tooLow,event.remediation?.tooHigh,event.remediation?.afterRepeatedErrors].filter((v):v is string=>typeof v==='string');
    if(!event.explanation.trim())issues.push(`${event.eventRef}: missing teacher explanation`);
    if(text.some(value=>unresolvedText.test(value)))issues.push(`${event.eventRef}: unresolved explanation value`);
    if(event.eventRef==='fraction:advanced:checkpoint'){
      if(!event.question?.trim())issues.push('fraction checkpoint question is required');
      const expected=canonical.expectedAnswer;
      const operandStrings=canonical.values.map(String);
      if(expected&&!operandStrings.includes(expected)&&new RegExp(`(?:=\\s*${escapeRegex(expected)}(?:\\b|$)|(?:réponse|résultat|answer)\\s+(?:est|is)?\\s*${escapeRegex(expected)}(?:\\b|$))`,'i').test(text.join(' ')))issues.push('advanced fraction checkpoint answer is disclosed before a response');
    }
  }
  return [...new Set(issues)];
}
