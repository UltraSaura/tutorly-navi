import { isExistingMathActivityExpression } from './unifiedExistingMathActivity';
import { phase7TeachingFixtures } from './phase7TeachingFixtures';
import { geometryTeachingFixtures } from './geometryTeachingFixtures';

export function isGeometryExplanationExpression(value:string){
  return /(?:géométr|geometr|distance|angle\s*[:=]|périmètre|perimeter|aire|area\s*[:=]|volume\s*[:=]|cercle|triangle|quadrilatère|symétrie|reflect-axis|pythagoras|thales|patron|net-face-count|droite parallèle|perpendicular)/i.test(value);
}
export function shouldUseGeometryArtifactSession(value:string,hasLearnerContext:boolean){
  return isGeometryExplanationExpression(value)&&(hasLearnerContext||Object.hasOwn(geometryTeachingFixtures,value.trim()));
}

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
