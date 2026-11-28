import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildCompleteLessonGenerationBrief, buildLessonGenerationBrief, parseExternalLessonJson, validateExternalLessonImport, type ExternalLessonImport } from './externalLessonImport';

const topic = { id: 'topic-1', name: 'Fractions', countryCode: 'FR', gradeCode: 'CM2', subjectId: 'maths', objectiveIds: ['obj-1', 'obj-2'], objectiveTexts: { 'obj-1': 'Comparer des fractions', 'obj-2': 'Additionner des fractions' }, requestedLanguage: 'fr' as const };
const level = (n: number) => ({ id: `level-${n}`, level_number: n, title: `Niveau ${n}`, purpose: 'Comprendre et appliquer.', difficulty: 'progression', objective_ids: ['obj-1', 'obj-2'], lesson: { lesson_goal: 'Atteindre l’objectif.', success_criteria: ['Je réussis.'], prerequisites: [{ id: `pre-${n}`, description: 'Lire une fraction.', prompt: 'Combien de parts ?', type: 'numeric', expected_answer: 2, remediation_hint: 'Compte les parts.' }], misconceptions: [{ id: `mis-${n}`, description: 'Confondre les parts.', detect_if: 'Réponse incorrecte.', feedback: 'Reviens au tout.', remediation_strategy: 'Dessine les parts.' }], sequence: [{ id: `concept-${n}`, type: 'concept', title: 'Explication', content: 'Une explication.', representation: 'a/b' }, { id: `visual-${n}`, type: 'visual', title: 'Barre', content: 'Une barre.', visual: { kind: 'fraction_bar', purpose: 'Voir les parts.', alt_text: 'Barre fractionnée.', data: { numerator: 1, denominator: 2 } } }, { id: `guided-${n}`, type: 'guided_example', context: 'Une recette.', steps: [{ instruction: 'Choisis les parts.', reason: 'Elles sont égales.' }] }, { id: `try-${n}`, type: 'student_try', question: 'Quelle fraction ?', answer_type: 'numeric', correct_answer: 1, hints: ['Compte le numérateur.'], success_feedback: 'Bravo.', error_feedback: 'Recommence.' }, { id: `mastery-${n}`, type: 'mastery_check', content: 'Vérifie tes acquis.', questions: [{ id: `q-${n}`, question: 'Quel résultat ?', answer_type: 'numeric', correct_answer: 1, skill: 'Fractions', difficulty: 1, success_feedback: 'Oui.', error_feedback: 'Non.' }] }], mastery: { skills: ['Fractions'], threshold: 0.8 } } });
const content = { version: '2.1', topic_goal: 'Maîtriser les fractions.', levels: [1, 2, 3, 4].map(level) };
const envelope = (overrides: Partial<ExternalLessonImport> = {}): ExternalLessonImport => ({ schema: 'stuwy.external-lesson.v1', topic_id: 'topic-1', country: 'FR', grade: 'CM2', subject: 'maths', language: 'fr', objective_ids: ['obj-1', 'obj-2'], lesson_content: content, ...overrides });

describe('external lesson import', () => {
  it('parses fenced JSON verbatim', () => expect(parseExternalLessonJson(`\n\`\`\`json\n${JSON.stringify(envelope())}\n\`\`\``).lesson_content).toEqual(content));
  it('rejects malformed JSON without repairing it', () => expect(() => parseExternalLessonJson('{"language":"fr",}')).toThrow(/invalid/i));
  it('accepts a complete bound four-level lesson', () => expect(validateExternalLessonImport(envelope(), topic).valid).toBe(true));
  it('rejects incorrect topic binding and missing objectives', () => {
    const result = validateExternalLessonImport(envelope({ topic_id: 'other', objective_ids: ['obj-1'] }), topic);
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.path)).toEqual(expect.arrayContaining(['topic_id', 'objective_ids']));
  });
  it('rejects a language mismatch and a fabricated nested objective', () => {
    const broken = structuredClone(content) as any;
    broken.levels[0].objective_ids = ['fabricated'];
    const result = validateExternalLessonImport(envelope({ language: 'en', lesson_content: broken }), topic);
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.path)).toEqual(expect.arrayContaining(['language', 'lesson_content.levels[0].objective_ids']));
  });
  it('rejects duplicate identifiers and wrong level count', () => {
    const broken = structuredClone(content) as any;
    broken.levels = broken.levels.slice(0, 3);
    broken.levels[1].id = broken.levels[0].id;
    const result = validateExternalLessonImport(envelope({ lesson_content: broken }), topic);
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.path.includes('levels'))).toBe(true);
  });
  it('brief contains the actual curriculum identifiers and JSON-only rule', () => {
    const brief = buildLessonGenerationBrief(topic, 'fr');
    expect(brief).toContain('obj-1');
    expect(brief).toContain('topic-1');
    expect(brief).toContain('Return JSON only');
    expect(buildCompleteLessonGenerationBrief(topic, 'fr')).toContain('SUPPORTED ACTIVITIES');
  });
  it('keeps the real CM2 French reference lesson import-ready', () => {
    const reference = parseExternalLessonJson(readFileSync(resolve(process.cwd(), 'docs/fixtures/stuwy-cm2-fractions-import.json'), 'utf8'));
    const referenceTopic = { id: 'b8c901c9-839c-47e1-b416-70d833b7df01', name: 'Les fractions', countryCode: 'fr', gradeCode: 'cm2', subjectId: 'f34e5bb1-34f0-41c8-aa3a-8f8b11f2f6de', objectiveIds: reference.objective_ids, requestedLanguage: 'fr' as const };
    expect(validateExternalLessonImport(reference, referenceTopic).valid).toBe(true);
  });
});
