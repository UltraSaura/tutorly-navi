import { validateLessonV21, type ContractIssue } from '@/types/lesson-v21-contract';
import { validateLessonVersion, type StagingTopicKind } from './lessonVersionWorkflow';

export type ExternalLessonTopicContext = {
  id: string;
  name: string;
  countryCode: string | null;
  gradeCode: string | null;
  subjectId: string | null;
  subjectName?: string | null;
  objectiveIds: string[];
  objectiveTexts?: Record<string, string>;
  requestedLanguage?: 'fr' | 'en';
};

export type ExternalLessonImport = {
  schema: 'stuwy.external-lesson.v1';
  topic_id: string;
  country: string;
  grade: string;
  subject: string;
  language: 'fr' | 'en';
  objective_ids: string[];
  lesson_content: unknown;
};

export type ExternalLessonImportValidation = {
  valid: boolean;
  issues: ContractIssue[];
  lessonContent: unknown | null;
};

const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const normalize = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase();

export function parseExternalLessonJson(input: string | unknown): ExternalLessonImport {
  let value: unknown = input;
  if (typeof input === 'string') {
    const source = input.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    try { value = JSON.parse(source); }
    catch (error) {
      const message = error instanceof SyntaxError ? error.message : 'Invalid JSON';
      throw new Error(`External lesson JSON is invalid: ${message}`);
    }
  }
  const candidate = record(value);
  if (!candidate) throw new Error('External lesson import must be a JSON object.');
  const required = ['schema', 'topic_id', 'country', 'grade', 'subject', 'language', 'objective_ids', 'lesson_content'];
  const missing = required.filter((key) => candidate[key] === undefined);
  if (missing.length) throw new Error(`External lesson import is missing: ${missing.join(', ')}.`);
  if (candidate.schema !== 'stuwy.external-lesson.v1') throw new Error('Unsupported external lesson schema. Expected stuwy.external-lesson.v1.');
  if (!nonEmpty(candidate.topic_id) || !nonEmpty(candidate.country) || !nonEmpty(candidate.grade) || !nonEmpty(candidate.subject)) throw new Error('topic_id, country, grade and subject must be non-empty strings.');
  if (candidate.language !== 'fr' && candidate.language !== 'en') throw new Error('language must be fr or en.');
  if (!Array.isArray(candidate.objective_ids) || candidate.objective_ids.length === 0 || candidate.objective_ids.some((id) => !nonEmpty(id))) throw new Error('objective_ids must be a non-empty string array.');
  if (!record(candidate.lesson_content)) throw new Error('lesson_content must be a JSON object.');
  return candidate as unknown as ExternalLessonImport;
}

function pedagogicalCoverage(content: Record<string, unknown>, levelPath: string, issues: ContractIssue[]) {
  const lesson = record(content.lesson);
  const sequence = Array.isArray(lesson?.sequence) ? lesson.sequence.map(record).filter(Boolean) as Record<string, unknown>[] : [];
  const types = new Set(sequence.map((block) => String(block.type)));
  const has = (predicate: (block: Record<string, unknown>) => boolean) => sequence.some(predicate);
  const require = (ok: boolean, key: string, message: string) => { if (!ok) issues.push({ path: `${levelPath}.lesson.sequence`, message: `${key}: ${message}` }); };
  require(has((b) => ['concept', 'rule', 'hook'].includes(String(b.type))), 'explanation', 'include a hook, concept or rule.');
  require(has((b) => ['guided_example', 'worked_example'].includes(String(b.type))), 'guided practice', 'include guided_example or worked_example.');
  require(has((b) => ['student_try', 'interactive_activity'].includes(String(b.type))), 'independent practice', 'include student_try or interactive_activity.');
  require(has((b) => b.type === 'visual' || b.visual !== undefined), 'illustration', 'include a visual block.');
  require(has((b) => typeof b.representation === 'string' || record(b.visual)?.kind === 'equation' || record(b.visual)?.kind === 'number_line' || record(b.visual)?.kind === 'fraction_bar' || record(b.visual)?.kind === 'coordinate_plane'), 'mathematical representation', 'include a representation or mathematical visual.');
  require(has((b) => Array.isArray(b.hints) && b.hints.length > 0), 'hints', 'include hints for a learner attempt.');
  require(has((b) => typeof b.error_feedback === 'string' && b.error_feedback.trim().length > 0), 'corrective feedback', 'include error_feedback.');
  require(types.has('mastery_check'), 'completion check', 'include mastery_check.');
}

export function validateExternalLessonImport(input: ExternalLessonImport, topic: ExternalLessonTopicContext, topicKind: StagingTopicKind = 'general'): ExternalLessonImportValidation {
  const issues: ContractIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  if (input.topic_id !== topic.id) add('topic_id', `Must match selected topic ${topic.id}.`);
  if (normalize(input.country) !== normalize(topic.countryCode)) add('country', `Must match curriculum country ${topic.countryCode ?? '—'}.`);
  if (normalize(input.grade) !== normalize(topic.gradeCode)) add('grade', `Must match curriculum grade ${topic.gradeCode ?? '—'}.`);
  if (normalize(input.subject) !== normalize(topic.subjectId) && normalize(input.subject) !== normalize(topic.subjectName)) add('subject', `Must match curriculum subject ${topic.subjectId ?? topic.subjectName ?? '—'}.`);
  if (topic.requestedLanguage && input.language !== topic.requestedLanguage) add('language', `Must match the selected language ${topic.requestedLanguage}.`);
  const expectedObjectives = new Set(topic.objectiveIds);
  const importedObjectives = new Set(input.objective_ids);
  input.objective_ids.forEach((id) => { if (!expectedObjectives.has(id)) add('objective_ids', `Objective ${id} is not linked to the selected topic.`); });
  topic.objectiveIds.forEach((id) => { if (!importedObjectives.has(id)) add('objective_ids', `Missing linked curriculum objective ${id}.`); });
  const content = record(input.lesson_content);
  const levels = Array.isArray(content?.levels) ? content.levels : [];
  if (levels.length !== 4) add('lesson_content.levels', 'Exactly four learning levels are required.');
  const titles = new Set<string>();
  const ids = new Set<string>();
  levels.forEach((level, index) => {
    const item = record(level);
    const path = `lesson_content.levels[${index}]`;
    if (!item) return;
    if (titles.has(normalize(item.title))) add(`${path}.title`, 'Level titles must be distinct.'); else titles.add(normalize(item.title));
    if (ids.has(String(item.id))) add(`${path}.id`, 'Level identifiers must be unique across the lesson.'); else ids.add(String(item.id));
    const levelObjectives = Array.isArray(item.objective_ids) ? item.objective_ids : [];
    if (levelObjectives.length === 0) add(`${path}.objective_ids`, 'Each level must declare at least one curriculum objective.');
    levelObjectives.forEach((id) => { if (!expectedObjectives.has(String(id))) add(`${path}.objective_ids`, `Objective ${String(id)} is not linked to the selected topic.`); });
    const lesson = record(item.lesson);
    const sequence = Array.isArray(lesson?.sequence) ? lesson.sequence : [];
    sequence.forEach((block, blockIndex) => {
      const b = record(block);
      if (!b) return;
      const blockId = String(b.id ?? '');
      if (blockId && ids.has(blockId)) add(`${path}.lesson.sequence[${blockIndex}].id`, `Duplicate identifier ${blockId}.`); else if (blockId) ids.add(blockId);
      const activity = record(b.activity);
      const activityId = String(activity?.id ?? '');
      if (activityId && ids.has(activityId)) add(`${path}.lesson.sequence[${blockIndex}].activity.id`, `Duplicate identifier ${activityId}.`); else if (activityId) ids.add(activityId);
    });
    pedagogicalCoverage(item, path, issues);
  });
  const contract = validateLessonVersion(input.lesson_content, { topicKind });
  [...contract.canonicalIssues, ...contract.pedagogicalIssues, ...contract.geometryIssues].forEach((issue) => issues.push(issue));
  const canonical = validateLessonV21(input.lesson_content, { prerequisiteFormat: 'staging' });
  if (!canonical.success && 'issues' in canonical) canonical.issues.filter((issue) => !issues.some((existing) => existing.path === issue.path && existing.message === issue.message)).forEach((issue) => issues.push(issue));
  return { valid: issues.length === 0, issues, lessonContent: issues.length === 0 ? input.lesson_content : null };
}

export function buildLessonGenerationBrief(topic: ExternalLessonTopicContext, language: 'fr' | 'en' = 'fr'): string {
  const objectiveLines = topic.objectiveIds.map((id) => `- ${id}: ${topic.objectiveTexts?.[id] ?? 'Use the curriculum objective text linked to this ID.'}`).join('\n');
  return `STUWY EXTERNAL LESSON GENERATION BRIEF\nSchema: stuwy.external-lesson.v1\nLanguage: ${language}\nCountry: ${topic.countryCode ?? ''}\nGrade: ${topic.gradeCode ?? ''}\nSubject: ${topic.subjectId ?? topic.subjectName ?? ''}\nTopic ID: ${topic.id}\nTopic: ${topic.name}\n\nCURRICULUM OBJECTIVES (use every ID exactly)\n${objectiveLines}\n\nOUTPUT\nReturn JSON only, with no Markdown fences, matching this shape:\n{"schema":"stuwy.external-lesson.v1","topic_id":"${topic.id}","country":"${topic.countryCode ?? ''}","grade":"${topic.gradeCode ?? ''}","subject":"${topic.subjectId ?? ''}","language":"${language}","objective_ids":${JSON.stringify(topic.objectiveIds)},"lesson_content":{"version":"2.1","topic_goal":"...","levels":[...]}}\n\nCONTRACT\nUse exactly four levels numbered 1–4. Each level needs a distinct title, purpose, objective_ids, and lesson with explanations, varied real-life examples, at least one visual and mathematical representation, guided practice, independent practice, hints, corrective feedback, and a mastery_check. Use only the seven supported interactive activities: fraction-select, fraction-bar, coordinate-plane, algebra-tiles, linear-function, line-fit, equation-decomposition. Use valid JSON numbers (decimal point, never a locale comma). Do not include prose outside the JSON.`;
}

export function buildCompleteLessonGenerationBrief(topic: ExternalLessonTopicContext, language: 'fr' | 'en' = 'fr'): string {
  const objectiveLines = topic.objectiveIds.map((id) => '- ' + id + ': ' + (topic.objectiveTexts?.[id] ?? 'Use the linked curriculum objective text.')).join('\n');
  const envelope = JSON.stringify({ schema: 'stuwy.external-lesson.v1', topic_id: topic.id, country: topic.countryCode ?? '', grade: topic.gradeCode ?? '', subject: topic.subjectId ?? '', language, objective_ids: topic.objectiveIds, lesson_content: { version: '2.1', topic_goal: '...', levels: [] } });
  return [
    'STUWY EXTERNAL LESSON GENERATION BRIEF',
    'Return JSON only; never add Markdown fences, comments or prose.',
    'Schema: stuwy.external-lesson.v1',
    'Country: ' + (topic.countryCode ?? '') + ' | Grade: ' + (topic.gradeCode ?? '') + ' | Subject: ' + (topic.subjectId ?? topic.subjectName ?? ''),
    'Topic ID: ' + topic.id + ' | Topic: ' + topic.name + ' | Language: ' + language,
    '', 'REAL CURRICULUM OBJECTIVES — use every ID exactly', objectiveLines,
    '', 'ENVELOPE EXAMPLE', envelope,
    '', 'LESSON CONTRACT',
    'lesson_content.version is 2.1. Include topic_goal and exactly four levels numbered 1, 2, 3, 4. Every level has a unique id and title, purpose, difficulty, objective_ids containing only linked IDs, and lesson.',
    'Every lesson has lesson_goal, success_criteria, prerequisites with id/description/prompt/type/expected_answer/remediation_hint, misconceptions with id/description/detect_if/feedback/remediation_strategy, sequence and mastery with skills/threshold. Every block and activity id is globally unique.',
    '', 'SUPPORTED BLOCKS',
    'hook, concept, rule, visual, prediction, guided_example, student_try, feedback_checkpoint, contrast, worked_example, reflection, mastery_check, interactive_activity. Use the exact fields of the existing Stuwy contract; do not invent fields.',
    '', 'SUPPORTED VISUALS',
    'clock, timeline, number_line, fraction_bar, fraction_circle, triangle, rectangle, circle, polygon, angle, symmetry, coordinate_plane, reference_grid, bar_chart, line_chart, geometric_solid, solid_section, measurement, unit_conversion, groups, comparison, part_whole, table, equation, diagram. Each visual must have drawable data, purpose and alt_text.',
    '', 'SUPPORTED ACTIVITIES',
    'fraction-select, fraction-bar, coordinate-plane, algebra-tiles, linear-function, line-fit, equation-decomposition only. Use schemaVersion 1, unique id, schoolLevel, title, prompt and the exact kind-specific fields in the Stuwy activity contract.',
    '', 'PEDAGOGY AND MATH',
    'Make four distinct, age-appropriate, progressively harder levels. Include explanations, varied real-life examples, an illustration, a mathematical representation, guided practice, independent exercises, targeted hints, corrective feedback, transfer exercises and completion checks in every level. Use safe LaTeX such as \\frac{3}{4} for stacked fractions. Use JSON decimal points, never locale decimal commas. Keep all learner-facing text in the selected language. Never reveal correct_answer before submission.',
  ].join('\n');
}
