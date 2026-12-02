import type { MultiplicationEngineResult, MultiplicationDigitStep } from '@/utils/unifiedMultiplicationEngine';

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

const unresolvedText = /\b(?:undefined|null|NaN)\b|\{\{[^}]+\}\}|\$\{[^}]+\}|<\s*(?:[^>]+)\s*>/i;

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
