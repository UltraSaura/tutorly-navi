import { describe, expect, it } from 'vitest';
import {
  buildUnifiedStudentContext,
  getUnifiedTutorFallbackReasons,
  getUnifiedTutorRendererFallbackReasons,
  hasMinimumUnifiedStudentContext,
  hasMinimumUnifiedRendererContext,
  isUnifiedTutorExplainEnabledFor,
  resolveUnifiedSimilarExample,
  resolveUniqueTopicObjectiveForExpression,
  selectUniqueTutorSkillMatch,
  selectUniqueTopicObjective,
  supportsUnifiedTutorLanguage,
} from './unifiedTutorRouting';
import type { CurriculumSkillMatch } from '@/types/smart-learning';

const skillMatch = (overrides: Partial<CurriculumSkillMatch> = {}): CurriculumSkillMatch => ({
  subject: 'math', gradeLevel: 'CM1', country: 'fr', topicId: 'topic-1', objectiveId: 'objective-1',
  skillTag: 'math:multiplication', keywords: ['multiplication'], confidence: 0.94,
  studentFriendlyLabel: 'Multiplication', source: 'homework', ...overrides,
});

describe('unified Tutor routing', () => {
  it('requires an operation-compatible objective when resolving an actual exercise', () => {
    const profile = { countryCode: 'fr', grade: 'CM1', subject: 'math', expression: '33 × 6' };
    expect(selectUniqueTutorSkillMatch([skillMatch({ objectiveText: 'Poser une multiplication' })], profile)?.objectiveId).toBe('objective-1');
    expect(selectUniqueTutorSkillMatch([skillMatch({ objectiveText: 'Poser une addition' })], profile)).toBeNull();
    expect(selectUniqueTutorSkillMatch([skillMatch()], profile)).toBeNull();
  });

  it('enables only when the flag and an allowed preview or dev host are both present', () => {
    expect(isUnifiedTutorExplainEnabledFor(true, 'tutorly-navi-abc-stuwy.vercel.app', false)).toBe(true);
    expect(isUnifiedTutorExplainEnabledFor(false, 'tutorly-navi-abc-stuwy.vercel.app', false)).toBe(false);
    expect(isUnifiedTutorExplainEnabledFor(true, 'stuwy.vercel.app', false)).toBe(false);
    expect(isUnifiedTutorExplainEnabledFor(true, 'stuwy.example.com', false)).toBe(false);
    expect(isUnifiedTutorExplainEnabledFor(true, 'localhost', true)).toBe(true);
  });

  it('uses the selected operation-compatible example and never returns the original exercise', () => {
    expect(resolveUnifiedSimilarExample('44 × 9', '33 × 4')).toBe('33 × 4');
    expect(resolveUnifiedSimilarExample('44 × 9', '44 × 9')).not.toBe('44 × 9');
    expect(resolveUnifiedSimilarExample('44 × 9', '347 ÷ 6')).not.toBe('347 ÷ 6');
    expect(resolveUnifiedSimilarExample('100 ÷ 6', '347 ÷ 6')).toBe('347 ÷ 6');
    expect(resolveUnifiedSimilarExample('x + 3 = 9', '33 × 4')).toBeNull();
    expect(resolveUnifiedSimilarExample('100 ÷ 0', '347 ÷ 6')).toBeNull();
    expect(resolveUnifiedSimilarExample('9999999999 × 9999999999', '3333333333 × 4444444444')).toBeNull();
  });

  it('requires an authenticated learner and preserves only known curriculum context', () => {
    expect(buildUnifiedStudentContext({ language: 'fr' })).toBeNull();
    expect(buildUnifiedStudentContext({ learnerId: 'learner-a', countryCode: 'fr', grade: 'CM1', language: 'fr' })).toEqual({
      learnerId: 'learner-a', countryCode: 'fr', grade: 'CM1', language: 'fr',
      curriculum: undefined, curriculumVersion: undefined, subject: undefined, objective: undefined, objectiveId: undefined, prerequisites: undefined, previousAttempts: undefined,
    });
    expect(hasMinimumUnifiedStudentContext(buildUnifiedStudentContext({ learnerId: 'learner-a', countryCode: 'fr', grade: 'CM1', language: 'fr' }))).toBe(false);
    expect(hasMinimumUnifiedStudentContext(buildUnifiedStudentContext({ learnerId: 'learner-a', language: 'fr' }))).toBe(false);
  });

  it('keeps safe arithmetic renderer eligibility independent from topic/objective library eligibility', () => {
    const context = buildUnifiedStudentContext({
      learnerId: 'learner-a', countryCode: 'fr', grade: 'CM1', language: 'fr', subject: 'math',
    });
    expect(hasMinimumUnifiedRendererContext(context)).toBe(true);
    expect(hasMinimumUnifiedStudentContext(context)).toBe(false);
    expect(getUnifiedTutorRendererFallbackReasons({
      flagEnabled: true,
      hostname: 'stuwy-pj51kyiwk-stuwy.vercel.app',
      isDev: false,
      language: 'fr',
      safeExampleAvailable: true,
      learnerId: context?.learnerId,
      countryCode: context?.countryCode,
      grade: context?.grade,
      subject: context?.subject,
    })).toEqual([]);
    expect(getUnifiedTutorRendererFallbackReasons({
      flagEnabled: true,
      hostname: 'stuwy-pj51kyiwk-stuwy.vercel.app',
      isDev: false,
      language: 'fr',
      safeExampleAvailable: true,
      learnerId: context?.learnerId,
      countryCode: context?.countryCode,
      grade: context?.grade,
      subject: context?.subject,
    })).not.toContain('topic_missing');
  });

  it('passes simple homework only when the supplied topic has one grade-applicable linked objective', () => {
    const objectives = [
      { id: 'objective-cm1', level: 'CM1', text: 'Multiplier par un nombre à un chiffre' },
      { id: 'objective-cm2', level: 'CM2', text: 'Multiplier par un nombre à deux chiffres' },
    ];
    const simpleObjective = selectUniqueTopicObjective(objectives, { topicId: 'topic-1', expectedTopicId: 'topic-1', grade: 'CM1' });
    expect(simpleObjective).toEqual(objectives[0]);
    expect(hasMinimumUnifiedStudentContext(buildUnifiedStudentContext({
      learnerId: 'learner-simple', countryCode: 'fr', grade: 'CM1', language: 'fr', subject: 'math',
      topicId: 'topic-1', objectiveId: simpleObjective?.id, objective: simpleObjective?.text,
    }))).toBe(true);
    expect(selectUniqueTopicObjective(objectives, { topicId: 'topic-1', expectedTopicId: 'topic-1', grade: 'Sixième' })).toBeNull();
    expect(selectUniqueTopicObjective(objectives, { topicId: undefined, expectedTopicId: undefined, grade: 'CM1' })).toBeNull();
    expect(selectUniqueTopicObjective([...objectives, { id: 'objective-cm1-2', level: 'CM1', text: 'Calculer un produit' }], { topicId: 'topic-1', expectedTopicId: 'topic-1', grade: 'CM1' })).toBeNull();
  });

  it('resolves a broad CM1 operations topic by the actual arithmetic operation without inventing an objective', () => {
    const objectives = [
      { id: 'division', level: 'cm1', text: 'Poser et effectuer des divisions euclidiennes avec un diviseur à un chiffre' },
      { id: 'decimal-multiplication', level: 'cm1', text: "Poser et effectuer des multiplications d'un nombre décimal par un nombre entier inférieur à 10" },
      { id: 'integer-multiplication', level: 'cm1', text: 'Poser et effectuer des multiplications de deux nombres entiers' },
      { id: 'parentheses', level: 'cm1', text: 'Savoir effectuer un calcul contenant des parenthèses' },
      { id: 'decimal-add-subtract', level: 'cm1', text: 'Poser en colonnes et effectuer des additions et des soustractions de nombres décimaux' },
      { id: 'estimate', level: 'cm1', text: 'Estimer le résultat d’une opération' },
    ];
    const result = resolveUniqueTopicObjectiveForExpression(objectives, {
      topicId: 'curriculum-topic',
      expectedTopicId: 'curriculum-topic',
      grade: 'CM1',
      countryCode: 'fr',
      topicContext: { countryCode: 'fr', grade: 'cm1', subject: 'mathematiques' },
      subject: 'math',
      expression: '23 × 4',
    });
    expect(result.objective?.id).toBe('integer-multiplication');
    expect(result.candidateCount).toBe(1);
    expect(getUnifiedTutorFallbackReasons({
      flagEnabled: true,
      hostname: 'stuwy-nm3jjz993-stuwy.vercel.app',
      isDev: false,
      language: 'fr',
      practiceAvailable: true,
      safeExampleAvailable: true,
      learnerId: 'isolated-test-learner',
      countryCode: 'fr',
      grade: 'CM1',
      subject: 'math',
      topicId: 'curriculum-topic',
      objectiveId: result.objective?.id,
    })).toEqual([]);

    expect(resolveUniqueTopicObjectiveForExpression(objectives, {
      topicId: 'curriculum-topic', expectedTopicId: 'curriculum-topic', grade: 'CM1',
      countryCode: 'France', topicContext: { countryCode: 'fr', grade: 'CM1', subject: 'Mathématiques' },
      subject: 'math', expression: '2,5 × 4',
    }).objective?.id).toBe('decimal-multiplication');
  });

  it('keeps safe fallback for a mismatched topic curriculum or ambiguous operation objective', () => {
    const objectives = [
      { id: 'a', level: 'CM1', text: 'Effectuer des multiplications de nombres entiers' },
      { id: 'b', level: 'CM1', text: 'Poser et effectuer des multiplications' },
    ];
    const base = {
      topicId: 'topic-a', expectedTopicId: 'topic-a', grade: 'CM1', countryCode: 'fr',
      topicContext: { countryCode: 'fr', grade: 'CM1', subject: 'mathematiques' }, subject: 'math', expression: '23 × 4',
    };
    expect(resolveUniqueTopicObjectiveForExpression(objectives, base)).toMatchObject({ objective: null, reason: 'ambiguous_operation_objective', candidateCount: 2 });
    expect(resolveUniqueTopicObjectiveForExpression(objectives, { ...base, topicContext: { ...base.topicContext, countryCode: 'be' } }).reason).toBe('curriculum_context_mismatch');
    expect(resolveUniqueTopicObjectiveForExpression(objectives, { ...base, topicContext: { ...base.topicContext, subject: 'sciences' } }).reason).toBe('unsupported_subject');
  });

  it('returns privacy-safe diagnostics for each routing eligibility failure', () => {
    expect(getUnifiedTutorFallbackReasons({
      flagEnabled: false, hostname: 'example.com', isDev: false, language: 'en',
      practiceAvailable: false, safeExampleAvailable: false,
    })).toEqual(expect.arrayContaining([
      'feature_flag_disabled', 'preview_host_not_allowed', 'language_not_supported',
      'interactive_practice_unavailable', 'safe_similar_example_unavailable', 'learner_missing',
      'country_missing', 'grade_missing', 'subject_missing', 'topic_missing', 'objective_missing',
    ]));
  });

  it('accepts a unique compatible grouped match and rejects missing, ambiguous or mismatched curriculum context', () => {
    const profile = { countryCode: 'fr', grade: 'cm1', subject: 'math' };
    const groupedMatch = selectUniqueTutorSkillMatch([skillMatch()], profile);
    expect(groupedMatch?.objectiveId).toBe('objective-1');
    expect(hasMinimumUnifiedStudentContext(buildUnifiedStudentContext({
      learnerId: 'learner-grouped', countryCode: 'fr', grade: 'CM1', language: 'fr', subject: 'math',
      topicId: groupedMatch?.topicId, objectiveId: groupedMatch?.objectiveId,
    }))).toBe(true);
    expect(selectUniqueTutorSkillMatch([skillMatch({ objectiveId: undefined })], profile)).toBeNull();
    expect(selectUniqueTutorSkillMatch([skillMatch(), skillMatch({ objectiveId: 'objective-2' })], profile)).toBeNull();
    expect(selectUniqueTutorSkillMatch([skillMatch({ country: 'be' })], profile)).toBeNull();
    expect(selectUniqueTutorSkillMatch([skillMatch({ country: 'France' })], profile)?.objectiveId).toBe('objective-1');
    expect(selectUniqueTutorSkillMatch([skillMatch({ gradeLevel: 'CM2' })], profile)).toBeNull();
    expect(selectUniqueTutorSkillMatch([skillMatch({ subject: 'science' })], profile)).toBeNull();
  });

  it('keeps English users on the existing localized Tutor explanation until unified copy is translated', () => {
    expect(supportsUnifiedTutorLanguage('fr')).toBe(true);
    expect(supportsUnifiedTutorLanguage('fr-CA')).toBe(true);
    expect(supportsUnifiedTutorLanguage('en')).toBe(false);
  });
});
