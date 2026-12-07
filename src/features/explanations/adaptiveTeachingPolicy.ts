import type { MultiplicationAssistanceMode } from './multiplicationCheckpointEngine';

export type TeachingStage = 'early-primary' | 'primary' | 'lower-secondary' | 'upper-secondary' | 'unknown';
export type TeachingApproach = 'concrete' | 'guided' | 'reasoning' | 'independent';
export interface TeachingProfile {
  countryCode?: string;
  curriculum?: string;
  curriculumVersion?: string;
  grade?: string;
  language?: string;
  objectiveId?: string;
  topicId?: string;
  learningObjective?: string;
  teachingMethod?: string;
}
const normalize = (s?: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const france = (s?: string) => /^(fr|france)$/.test(normalize(s));
/** Grade shapes communication, never mastery. Do not equate unrelated national grades. */
export function resolveTeachingStage(profile: TeachingProfile): TeachingStage {
  const grade = normalize(profile.grade).replace(/\s+/g, '');
  if (!france(profile.countryCode)) return 'unknown';
  if (/^(cp|ce1)$/.test(grade)) return 'early-primary';
  if (/^(ce2|cm1|cm2)$/.test(grade)) return 'primary';
  if (/^[6543](e|eme)$/.test(grade)) return 'lower-secondary';
  if (/^(2nde|2de|seconde|1ere|1re|premiere|term|terminale)$/.test(grade)) return 'upper-secondary';
  return 'unknown';
}

/** The context is supplied by the existing authoritative resolver; this function
 * does not verify curriculum records, grant access, or select a new mathematical engine.
 */
export function resolveAdaptiveTeachingPolicy(profile: TeachingProfile, support: MultiplicationAssistanceMode) {
  const stage = resolveTeachingStage(profile);
  const hasLinkedCurriculumContext = Boolean(profile.countryCode && profile.grade && profile.curriculum && profile.curriculumVersion && profile.objectiveId && profile.topicId);
  const approach: TeachingApproach = support === 'intensive' ? 'concrete'
    : support === 'independent' ? 'independent'
    : stage === 'early-primary' ? 'concrete'
    : stage === 'lower-secondary' || stage === 'upper-secondary' ? 'reasoning'
    : 'guided';
  const objective = normalize(profile.learningObjective);
  const writtenCalculationRequested = hasLinkedCurriculumContext && (
    profile.teachingMethod === 'place-value-column' || /\b(poser|posee?|calcul ecrit|written calculation)\b/.test(objective)
  );
  return { stage, approach, hasLinkedCurriculumContext, writtenCalculationRequested };
}
