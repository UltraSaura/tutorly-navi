import type { GroupedRetryPractice } from '@/types/chat';
import { detectOperationType, type OperationType } from '@/utils/operationTypeDetector';

export type ReusableExampleMetadata = {
  sourceSignature: string | null;
  exerciseFamily: OperationType;
  gradeLevel: string;
  countryCode: string;
  curriculumKey: string;
  language: 'en' | 'fr';
  difficultyBand: string;
  teachingMethod: string;
};

export type ReusableExampleRecord = ReusableExampleMetadata & {
  id: string;
  exampleSignature: string;
  artifact: GroupedRetryPractice;
  validationStatus: 'technical_validated' | 'approved';
  usageCount: number;
  qualityScore: number;
};

/**
 * Returns a conservative signature for the first supported mathematical
 * expression. Unsupported structures return null and are never reused by
 * collision-sensitive matching.
 */
export function normalizeMathematicalSignature(value: string): string | null {
  const match = value
    .replace(/[×xX]/g, '*')
    .replace(/[÷]/g, '/')
    .match(/\b(\d+(?:[.,]\d+)?)\s*([+\-*/])\s*(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const left = match[1].replace(',', '.');
  const right = match[3].replace(',', '.');
  const operator = match[2];
  if (operator === '*' || operator === '+') return [left, right].sort().join(operator);
  return `${left}${operator}${right}`;
}

export function hasOriginalHomeworkCollision(sourceSignature: string | null, exampleSignature: string | null) {
  return Boolean(sourceSignature && exampleSignature && sourceSignature === exampleSignature);
}

export function isReusableExampleSuitable(
  candidate: Pick<ReusableExampleRecord, 'sourceSignature' | 'exampleSignature' | 'exerciseFamily' | 'gradeLevel' | 'countryCode' | 'curriculumKey' | 'language' | 'validationStatus'>,
  request: ReusableExampleMetadata,
) {
  return candidate.validationStatus === 'technical_validated' || candidate.validationStatus === 'approved'
    ? candidate.exerciseFamily === request.exerciseFamily
      && candidate.gradeLevel === request.gradeLevel
      && candidate.countryCode === request.countryCode
      && candidate.curriculumKey === request.curriculumKey
      && candidate.language === request.language
      && !hasOriginalHomeworkCollision(request.sourceSignature, candidate.exampleSignature)
      && Boolean(candidate.exampleSignature)
    : false;
}

export function chooseReusableExample<T extends ReusableExampleRecord>(candidates: T[], request: ReusableExampleMetadata) {
  return candidates
    .filter((candidate) => isReusableExampleSuitable(candidate, request))
    .sort((a, b) => (b.qualityScore - a.qualityScore) || (b.usageCount - a.usageCount) || a.id.localeCompare(b.id))[0] ?? null;
}

export function buildReusableExampleMetadata(input: {
  sourcePrompt: string;
  language: string;
  schoolLevel?: string;
  country?: string;
  curriculum?: string;
  difficultyBand: string;
  teachingMethod?: string;
}): ReusableExampleMetadata {
  const language = /^fr/i.test(input.language) ? 'fr' : 'en';
  const countryCode = (input.country || 'unknown').trim().toLowerCase();
  const curriculumKey = (input.curriculum || 'local curriculum').trim().toLowerCase();
  const gradeLevel = (input.schoolLevel || 'unknown').trim().toLowerCase();
  return {
    sourceSignature: normalizeMathematicalSignature(input.sourcePrompt),
    exerciseFamily: detectOperationType(input.sourcePrompt).type,
    gradeLevel,
    countryCode,
    curriculumKey,
    language,
    difficultyBand: input.difficultyBand,
    teachingMethod: input.teachingMethod || 'guided example',
  };
}

export const __reusableExampleLibraryTest = {
  normalizeMathematicalSignature,
  hasOriginalHomeworkCollision,
  isReusableExampleSuitable,
  chooseReusableExample,
  buildReusableExampleMetadata,
};
