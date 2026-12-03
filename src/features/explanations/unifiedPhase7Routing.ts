import { isExistingMathActivityExpression } from './unifiedExistingMathActivity';

export function isPhase7ExplanationExpression(value: string) {
  return isExistingMathActivityExpression(value)
    || /(?:\b[xy]\b|x²|x\^2|f\s*\(\s*x\s*\)|coordonnées|point\s*\()/i.test(value);
}
