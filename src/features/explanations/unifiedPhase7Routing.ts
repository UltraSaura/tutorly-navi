import { isExistingMathActivityExpression } from './unifiedExistingMathActivity';
import { phase7TeachingFixtures } from './phase7TeachingFixtures';

export function isPhase7ExplanationExpression(value: string) {
  return isExistingMathActivityExpression(value)
    || /(?:\b[xy]\b|x²|x\^2|f\s*\(\s*x\s*\)|coordonnées|point\s*\()/i.test(value);
}

export function shouldUsePhase7ArtifactSession(value:string, hasLearnerContext:boolean) {
  return isPhase7ExplanationExpression(value)
    && (hasLearnerContext || Object.hasOwn(phase7TeachingFixtures, value.trim()));
}

export function shouldUseExistingMathActivityDemo(value:string, hasLearnerContext:boolean) {
  return !hasLearnerContext && isExistingMathActivityExpression(value);
}
