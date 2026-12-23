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
/** Canonical topic/objective grade code; aliases apply only within France. */
export function canonicalTeachingGrade(country?: string | null, grade?: string | null): string {
  const code = normalize(grade ?? undefined).replace(/\s+/g, '');
  if (!france(country ?? undefined)) return code;
  if (/^[6543](e|eme)$/.test(code)) return code[0] + 'eme';
  if (/^(2nde|2de|seconde)$/.test(code)) return '2nde';
  if (/^(1ere|1re|premiere)$/.test(code)) return '1ere';
  if (/^(term|terminale)$/.test(code)) return 'terminale';
  return code;
}

/** The applicability enum uses a different representation than topic grade codes.
 * Unknown or foreign grades must not be cast to a French curriculum enum.
 */
export function frenchApplicabilityGrade(country?: string | null, grade?: string | null): string | null {
  if (!france(country ?? undefined)) return null;
  const code = canonicalTeachingGrade(country, grade);
  if (/^(cp|ce1|ce2|cm1|cm2)$/.test(code)) return code.toUpperCase();
  if (/^[6543]eme$/.test(code)) return code[0] + 'e';
  if (code === '1ere') return '1re';
  return /^(2nde|terminale)$/.test(code) ? code : null;
}

/** Grade shapes communication, never mastery. Do not equate unrelated national grades. */
export function resolveTeachingStage(profile: TeachingProfile): TeachingStage {
  if (!france(profile.countryCode)) return 'unknown';
  const grade = canonicalTeachingGrade(profile.countryCode, profile.grade);
  if (/^(cp|ce1)$/.test(grade)) return 'early-primary';
  if (/^(ce2|cm1|cm2)$/.test(grade)) return 'primary';
  if (/^[6543]eme$/.test(grade)) return 'lower-secondary';
  if (/^(2nde|1ere|terminale)$/.test(grade)) return 'upper-secondary';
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

export type MultiplicationMethod = 'tables' | 'groups';

/** Use a linked objective when available. Grade provides a conservative presentation
 * default only, and never establishes mastery or an official curriculum match.
 */
export function resolveMultiplicationMethod(profile?: TeachingProfile): MultiplicationMethod {
  if (!profile) return 'tables';
  const linked = Boolean(profile.topicId && profile.objectiveId && profile.curriculum && profile.curriculumVersion);
  const objective = linked ? normalize(profile.learningObjective) : '';
  const method = linked ? normalize(profile.teachingMethod) : '';
  if (method === 'place-value-column' || /multiplication posee|poser.*multiplication|tables? (de |des )?multiplication|faits? multiplicatifs|written multiplication/.test(objective)) return 'tables';
  if (/sens de la multiplication|decouvrir.*multiplication|addition (repetee|reiteree)|groupes egaux|equal groups/.test(objective) || method === 'equal-groups') return 'groups';
  const grade = canonicalTeachingGrade(profile.countryCode, profile.grade);
  return france(profile.countryCode) && /^(cp|ce1)$/.test(grade) ? 'groups' : 'tables';
}
