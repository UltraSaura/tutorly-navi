import { beginLearnerJob } from '@/features/family/profileRuntime';
import { GroupedAnswerPayload, GroupedRetryPractice, ProblemRow, ProblemRowEvaluation, ProblemSubmission } from '@/types/chat';
import { supabase } from '@/integrations/supabase/client';
import {
  applyGroupedAnswers,
  applyGroupedEvaluation,
  cleanGroupedProblemDisplayText,
  createProblemSubmissionFromText,
} from '@/utils/problemSubmission';
import {
  analyzeExerciseProfile,
  countOperandDigits,
  detectOperationType,
  generateFallbackExampleWithDigits,
  generateProfileMatchedExample,
  type OperationType,
  validateExampleOperationType,
} from '@/utils/operationTypeDetector';
import { buildReusableExampleMetadata, validateReusableArtifact } from '@/services/reusableExampleLibrary';

const GROUPED_GRADING_TIMEOUT_MS = 20000;
const GROUPED_RETRY_PRACTICE_TIMEOUT_MS = 20000;
const GROUPED_PROBLEM_EXTRACTION_USAGE_TYPE = 'grouped_problem_extraction';
const GROUPED_PROBLEM_GRADING_USAGE_TYPE = 'grouped_problem_grading';
const GROUPED_RETRY_PRACTICE_USAGE_TYPE = 'grouped_retry_practice';
const GROUPED_RETRY_PRACTICE_CACHE_VERSION = 5;
const GROUPED_RETRY_PRACTICE_SUBJECT_ID = 'grouped_homework';

export const DEFAULT_GROUPED_PROBLEM_GRADING_PROMPT = `You are grading a grouped homework problem.
Return ONLY valid JSON. Do not use markdown fences. Do not include prose outside JSON.
Use originalProblemContext as the source of truth for the exercise statement, values, diagrams described by OCR, shared context, row prompts, and correct mathematical interpretation.
Use studentAnswerEvidence only as the student's submitted work.
Never replace or reinterpret original problem values using numbers from the student's answer, justification, or OCR. If studentAnswerEvidence contains different numbers from originalProblemContext, treat that as student work evidence only.
Only grade rows present in studentAnswerEvidence. Do not evaluate, mention, correct, reveal, or explain unsubmitted/unselected rows. Return evaluations only for submitted row IDs.
Keep feedback row-specific and do not split the parent grouped problem into independent exercises.

For grouped_choice_problem rows:
- The student is selecting assertions they believe are correct. A selected row means "I think this assertion is correct".
- Check both the selected assertion and the justification when justification is required.
- The justification may be typed text OR extracted text from uploaded justification attachments.
- Use each selected row's studentAnswerEvidence.extractedAttachmentText as student work evidence.
- Do not say "no justification was provided" when a selected row has readable extracted attachment text.
- if the assertion is mathematically correct and justification is sufficient => status "correct"
- if the assertion is mathematically correct but justification is missing or weak => status "partial"
- if the assertion is mathematically false => status "incorrect"

For grouped_problem rows:
For calculation/text rows, grade the typedAnswer against the row prompt and shared context.
Do not require typed explanations, uploaded proof, or justification for calculation/text rows unless requiresJustification is explicitly true.
For calculation/text rows with no proof required, never return partial/incomplete solely because justification is absent.
Grade the typed answer first; mention missing justification only when requiresJustification is true.
When a calculation/text row has a correct typedAnswer and requiresJustification is false, return status "correct" even if the student did not explain the calculation.
For symbolic geometry rows, compute section variables first (for example x = 1,5), then compute dimensions (for example EF = 2x) before deciding the expected answer.
For construction rows, use typedAnswer plus extractedAttachmentText as proof. If no readable construction proof is present, return status "partial" or "incomplete" and ask for a clearer photo/file.
Keep feedback row-specific and do not split the parent problem into independent exercises.

Return exactly this JSON shape:
{
  "status": "evaluated",
  "overallFeedback": "summary of submitted rows only",
  "missingAnswers": [],
  "recommendedNextAction": "string",
  "sections": [
    {
      "id": "section id from input",
      "rows": [
        {
          "id": "row id from input",
          "label": "row label from input",
          "evaluation": {
            "selectedAnswer": "student answer summary",
            "correctAnswer": "expected result or method summary",
            "isCorrect": true,
            "justificationProvided": true,
            "justificationSufficient": true,
            "status": "correct",
            "feedback": "specific feedback",
            "explanation": "short explanation",
            "score": 1
          }
        }
      ]
    }
  ]
}`;

export const DEFAULT_GROUPED_PROBLEM_EXTRACTION_PROMPT = `You are extracting a complete homework problem for a tutoring app.
Return ONLY valid JSON. Do not use markdown fences. Do not include prose outside JSON.
Preserve the original grouped structure. Do not split assertions or numbered sub-questions into separate exercises.
Detect grouped answer choices like Vrai/Faux, QCM, yes/no, and repeated row choices.
Detect multi-part geometry/construction/calculation problems with shared context and numbered questions.
Preserve labels A, B, C, D and shared contexts.
For true/false assertions, keep the student-facing prompts as assertions; do not rewrite them as tasks like "calculate the average".
Return this JSON shape:
{
  "responseType": "grouped_choice_problem|grouped_problem",
  "problemId": "string",
  "title": "string",
  "problemStatement": "string",
  "instructions": "string",
  "answerType": "true_false|text",
  "requiresJustification": true,
  "options": ["Vrai", "Faux"],
  "keepGrouped": true,
  "sections": [
    {
      "id": "section-1",
      "title": "string",
      "context": "shared context",
      "rows": [
        {
          "id": "row-A",
          "label": "A",
          "prompt": "original assertion text or numbered question text",
          "answerType": "true_false|text",
          "rowKind": "choice|calculation|construction|text",
          "options": ["Vrai", "Faux"],
          "requiresJustification": true
        }
      ]
    }
  ]
}`;

export const DEFAULT_GROUPED_RETRY_PRACTICE_PROMPT = `You are creating an "Explication" for ONE selected row in a grouped homework problem.
Return ONLY valid JSON. Do not use markdown fences. Do not include prose outside JSON.

Goal: produce the clearest possible short teaching sequence, not a correction sheet.
- Teach the transferable idea with ONE changed example, then check understanding and send the learner back to the original exercise.
- Adapt terminology, representation, difficulty and sentence length to profile.schoolLevel, profile.country, profile.curriculum and profile.responseLanguage.
- Treat learningStyle only as a presentation preference, never as a fixed label.
- For primary pupils, prefer concrete meaning and decomposition before mechanical rules.
- Select the simplest representation that fits the topic: place value, decomposition, number line, fraction bar, array, bar model, ratio table, graph, diagram or symbolic steps.

Required sequence:
- concept: one short explanation of what the idea means and why it works.
- teachingStrategy: name the chosen representation or strategy in a few words.
- similarProblem: ONE question in the same mathematical family, operand types, constraints and approximate difficulty, but with changed exercise-specific values/context. Do not solve it here.
- animationSteps: 3 to 6 meaningful frames that solve only the similarProblem. Each frame contains one transformation, why it is valid, and exact equation substrings to highlight. The first frame must teach something; never add an empty introduction frame.
- understandingCheck: ONE self-contained multiple-choice question with exactly 3 distinct choices. Use one fresh set of values and one unambiguous task. It must test the same key idea without repeating the worked example's final calculation. Include the correct choice and a brief explanation for feedback.
- method: a concise reusable summary, not a duplicate transcript of animationSteps.
- commonMistake: one likely trap. Do not claim the student made it unless their working proves that.
- retryPrompt: invite the learner to apply the strategy to the original exercise without restating or solving it.
- parentHelpHint: one short guardian-facing question or null.
- diagram: use a supported geometry diagram only when it genuinely helps; otherwise null.

Strict privacy and learning rules:
- Do NOT copy the exact original exercise text.
- Do NOT reuse numbers, expressions, dimensions, labels, or concrete examples from the original selected row or shared context.
- Do NOT reveal, mention, evaluate, correct, or explain unselected rows.
- Do NOT solve the original row directly.
- Do NOT give the original exercise's final answer as the teaching content.
- Do NOT tell the student whether their original answer is correct inside this teaching response.
- Keep all worked content focused on the similar example and transferable method.
- The similar example MUST stay in the same exercise family as the original selected row:
  - decimal → decimal
  - fraction → fraction
  - percentage → percentage
  - division with remainder → division with remainder
  - exact division → exact division
- Keep the same digit band when possible: 1-digit, 2-digit, or 3+ digit.
- Preserve operand TYPES. A whole-number operand must remain a whole number: never rewrite 2 as 2.0 and never create unnecessary zero partial products.
- Choose the simplest useful strategy first. For multiplication by 10, 100, or numbers ending in zeros, multiply the non-zero digits and then append the correct number of zeros. Keep each explanation sentence short and explicit.
- For decimal exercises, keep the same number of decimal places when possible. Explain place value or decomposition before any shortcut. Never say "remove the decimal point" without explicitly explaining the scale change and its reversal.
- If the original addition requires a carry/retained 1, the similar example must also require a carry.
- If the original subtraction requires a borrow/emprunt, the similar example must also require a borrow.
- Use only ONE set of values throughout similarProblem and animationSteps. Never introduce or merge a second example inside those frames.
- The understanding check must use values different from both the original exercise and the worked example. Do not show its answer in the question or visual before the learner responds.
- For division with remainder, verify q × divisor + remainder = dividend and 0 ≤ remainder < divisor in the worked example and the understanding check.
- For primary pupils, ask one concrete question at a time. Never combine two questions, two examples, or two remainder statements in one sentence.
- Silently solve the worked example and the understanding check before returning JSON. Rebuild the response if any equality, choice, remainder, unit, or explanation is inconsistent.

Return exactly this JSON shape:
{
  "concept": "student-friendly explanation of the underlying idea, not the original answer",
  "teachingStrategy": "short name of the age-appropriate representation or strategy",
  "similarProblem": "question for one changed example",
  "diagram": null,
  "animationSteps": [
    {
      "title": "short action label",
      "equation": "exact mathematical statement for this frame",
      "explanation": "one or two short sentences explaining why this works",
      "highlight": ["exact substring from equation"]
    }
  ],
  "understandingCheck": {
    "question": "one short, self-contained and unambiguous question",
    "choices": ["choice 1", "choice 2", "choice 3"],
    "correctChoice": "exactly one string from choices",
    "explanation": "brief feedback explaining why"
  },
  "method": "short reusable summary of the strategy",
  "retryPrompt": "encouragement to retry the original without revealing its answer",
  "commonMistake": "one likely misconception or trap and how to avoid it",
  "parentHelpHint": "short guardian guidance or null"
}

When diagram is non-null, use type rectangle, square, triangle or circle and provide only labels, dimensions and a short caption that exactly match the similar example.`;

async function loadActivePromptTemplate(
  usageType: string,
  fallbackPrompt: string,
  logLabel: string,
  client: Pick<typeof supabase, 'from'> = supabase
): Promise<string> {
  try {
    const { data, error } = await client
      .from('prompt_templates')
      .select('prompt_content')
      .eq('usage_type', usageType)
      .eq('is_active', true)
      .order('priority', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn(`[problemSubmissionService] Failed to load ${logLabel} prompt:`, error);
      return fallbackPrompt;
    }

    const prompt = typeof data?.prompt_content === 'string' ? data.prompt_content.trim() : '';
    return prompt || fallbackPrompt;
  } catch (error) {
    console.warn(`[problemSubmissionService] Unexpected ${logLabel} prompt load failure:`, error);
    return fallbackPrompt;
  }
}

async function loadGroupedProblemExtractionPrompt(
  client: Pick<typeof supabase, 'from'> = supabase
): Promise<string> {
  return loadActivePromptTemplate(
    GROUPED_PROBLEM_EXTRACTION_USAGE_TYPE,
    DEFAULT_GROUPED_PROBLEM_EXTRACTION_PROMPT,
    'grouped problem extraction',
    client
  );
}

async function loadGroupedProblemGradingPrompt(
  client: Pick<typeof supabase, 'from'> = supabase
): Promise<string> {
  return loadActivePromptTemplate(
    GROUPED_PROBLEM_GRADING_USAGE_TYPE,
    DEFAULT_GROUPED_PROBLEM_GRADING_PROMPT,
    'grouped problem grading',
    client
  );
}

async function loadGroupedRetryPracticePrompt(
  client: Pick<typeof supabase, 'from'> = supabase
): Promise<string> {
  const prompt = await loadActivePromptTemplate(
    GROUPED_RETRY_PRACTICE_USAGE_TYPE,
    DEFAULT_GROUPED_RETRY_PRACTICE_PROMPT,
    'grouped retry practice',
    client
  );
  const supportsAdaptiveFlow = prompt.includes('animationSteps') && prompt.includes('understandingCheck');
  if (!supportsAdaptiveFlow) {
    console.warn('[problemSubmissionService] Active grouped retry prompt is outdated; using bundled adaptive prompt.');
    return DEFAULT_GROUPED_RETRY_PRACTICE_PROMPT;
  }
  return prompt;
}

function extractJsonObject(content: unknown): any | null {
  if (!content) return null;
  if (typeof content === 'object') return content;
  if (typeof content !== 'string') return null;

  try {
    const fenced = content.match(/```json\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1] : content;
    return JSON.parse(candidate);
  } catch {
    const objectMatch = content.match(/\{[\s\S]*\}/);
    if (!objectMatch) return null;
    try {
      return JSON.parse(objectMatch[0]);
    } catch {
      return null;
    }
  }
}

function selectedEvaluatedRowsForRetryPractice(problem: ProblemSubmission, rowId?: string) {
  return problem.sections.flatMap(section =>
    section.rows
      .filter(row => row.selected && row.evaluation && (!rowId || row.id === rowId))
      .map(row => ({
        sectionId: section.id,
        sectionTitle: section.title,
        sectionContext: section.context,
        rowId: row.id,
        label: row.label,
        prompt: row.prompt,
        relatedContext: row.relatedContext,
        justification: row.justification,
        justificationAttachments: (row.justificationAttachments || []).map(attachment => ({
          filename: attachment.filename,
          extractedText: attachment.extractedText,
          extractionStatus: attachment.extractionStatus,
        })),
        evaluationStatus: row.evaluation?.status,
        feedback: row.evaluation?.feedback,
        explanation: row.evaluation?.explanation,
      }))
  );
}

type GroupedRetryPracticeProfile = {
  responseLanguage?: string;
  schoolLevel?: string;
  country?: string;
  curriculum?: string;
  learningStyle?: string;
};

type GroupedRetryPracticeReuseMeta = {
  operationType: OperationType;
  digitBand: 'one_digit_example_required' | 'two_digit_example_required' | 'three_digit_example_required' | 'non_arithmetic';
  responseLanguage: 'French' | 'English';
  subjectId: string;
  schoolLevel?: string;
};

function buildGroupedRetryPracticeHash(prompt: string, responseLanguage: 'French' | 'English') {
  return `grouped-retry:${prompt.toLowerCase().replace(/\s+/g, '')}:${responseLanguage.toLowerCase()}:v${GROUPED_RETRY_PRACTICE_CACHE_VERSION}`;
}

function deriveGroupedRetryArithmeticSource(problem: ProblemSubmission, selectedPrompt: string): string {
  const baseOp = detectOperationType(selectedPrompt).type;
  const candidates = [
    selectedPrompt,
    problem.rawText,
    problem.statement,
    problem.title,
    problem.sharedContext,
    ...problem.sections.flatMap(section => [
      section.context,
      ...section.rows.flatMap(row => [row.prompt, row.relatedContext]),
    ]),
  ]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .map(value => value.trim());

  const scored = candidates
    .map(candidate => ({
      candidate,
      operationType: detectOperationType(candidate).type,
      digits: countOperandDigits(candidate).maxDigits,
    }))
    .filter(item => item.operationType !== 'unknown' && item.digits > 0);

  const sameOperation = scored.filter(item => item.operationType === baseOp);
  const preferredPool = sameOperation.length > 0 ? sameOperation : scored;
  const best = preferredPool.sort((a, b) => b.digits - a.digits)[0];

  return best?.candidate || selectedPrompt;
}

function getGroupedRetryPracticeDigitBand(prompt: string): GroupedRetryPracticeReuseMeta['digitBand'] {
  const op = detectOperationType(prompt).type;
  if (op === 'unknown') return 'non_arithmetic';
  const { maxDigits } = countOperandDigits(prompt);
  if (maxDigits <= 1) return 'one_digit_example_required';
  if (maxDigits === 2) return 'two_digit_example_required';
  return 'three_digit_example_required';
}

function deriveReusableTeachingMethod(prompt: string, wantsDiagram: boolean) {
  const normalized = prompt.toLowerCase();
  if (wantsDiagram || /géométr|geometr|rectangle|triangle|cercle|perimet|area|aire/.test(normalized)) return 'diagram-guided';
  if (/fraction|frac/.test(normalized)) return 'fraction representation';
  if (/retenue|carry|emprunt|borrow|regroup/.test(normalized)) return 'place-value regrouping';
  if (/equation|équation|inconnue|unknown/.test(normalized)) return 'balance equation';
  if (/multipli|fois|×|\bx\b|\*/.test(normalized)) return 'array multiplication';
  if (/divis|partag|÷|\//.test(normalized)) return 'equal groups';
  return 'guided example';
}

function buildDeterministicRetryFallback(sourcePrompt: string, language: string): GroupedRetryPractice {
  const profile = analyzeExerciseProfile(sourcePrompt);
  const similarProblem = generateProfileMatchedExample(profile);
  const isFrench = language === 'fr';
  const operation = profile.operationType;
  const workedExpression = similarProblem.split('=')[0]?.trim() || similarProblem;
  const operationLabel = isFrench
    ? ({ addition: 'addition', subtraction: 'soustraction', multiplication: 'multiplication', division: 'division' } as const)[operation] || 'calcul'
    : ({ addition: 'addition', subtraction: 'subtraction', multiplication: 'multiplication', division: 'division' } as const)[operation] || 'calculation';

  const checkByOperation = isFrench
    ? ({
      addition: { question: 'Combien font 7 + 5 ?', choices: ['11', '12', '13'], correctChoice: '12', explanation: '7 unités et 5 unités font 12 unités.' },
      subtraction: { question: 'Combien font 14 − 6 ?', choices: ['6', '8', '10'], correctChoice: '8', explanation: 'On retire 6 à 14 : il reste 8.' },
      multiplication: { question: 'Combien font 3 × 4 ?', choices: ['7', '12', '16'], correctChoice: '12', explanation: '3 groupes de 4 font 12.' },
      division: { question: 'Combien font 24 ÷ 6 ?', choices: ['3', '4', '6'], correctChoice: '4', explanation: '24 partagé en 6 groupes donne 4 dans chaque groupe.' },
    } as const)[operation]
    : ({
      addition: { question: 'What is 7 + 5?', choices: ['11', '12', '13'], correctChoice: '12', explanation: '7 units and 5 units make 12 units.' },
      subtraction: { question: 'What is 14 − 6?', choices: ['6', '8', '10'], correctChoice: '8', explanation: 'Take 6 away from 14: 8 remains.' },
      multiplication: { question: 'What is 3 × 4?', choices: ['7', '12', '16'], correctChoice: '12', explanation: '3 groups of 4 make 12.' },
      division: { question: 'What is 24 ÷ 6?', choices: ['3', '4', '6'], correctChoice: '4', explanation: '24 shared into 6 equal groups gives 4 in each group.' },
    } as const)[operation];

  const fractionCheck = profile.numberKind === 'fraction'
    ? (isFrench
      ? { question: operation === 'division' ? 'Combien font 1/2 ÷ 1/4 ?' : operation === 'multiplication' ? 'Combien font 2/3 × 3/4 ?' : operation === 'subtraction' ? 'Combien font 3/4 − 1/4 ?' : 'Combien font 1/2 + 1/4 ?', choices: operation === 'division' ? ['1', '2', '4'] : operation === 'multiplication' ? ['1/2', '2/7', '5/6'] : operation === 'subtraction' ? ['1/4', '1/2', '3/4'] : ['1/4', '3/4', '1'], correctChoice: operation === 'division' ? '2' : operation === 'multiplication' ? '1/2' : operation === 'subtraction' ? '1/2' : '3/4', explanation: 'Compare les parts de même unité puis applique l’opération.' }
      : { question: operation === 'division' ? 'What is 1/2 ÷ 1/4?' : operation === 'multiplication' ? 'What is 2/3 × 3/4?' : operation === 'subtraction' ? 'What is 3/4 − 1/4?' : 'What is 1/2 + 1/4?', choices: operation === 'division' ? ['1', '2', '4'] : operation === 'multiplication' ? ['1/2', '2/7', '5/6'] : operation === 'subtraction' ? ['1/4', '1/2', '3/4'] : ['1/4', '3/4', '1'], correctChoice: operation === 'division' ? '2' : operation === 'multiplication' ? '1/2' : operation === 'subtraction' ? '1/2' : '3/4', explanation: 'Compare equal-sized parts, then apply the operation.' })
    : undefined;
  const check = fractionCheck || checkByOperation || (isFrench
    ? { question: 'Quelle est la première étape utile ?', choices: ['Repérer les nombres', 'Changer de problème', 'Donner une réponse au hasard'], correctChoice: 'Repérer les nombres', explanation: 'On commence par comprendre les données de l’exemple différent.' }
    : { question: 'What is the first useful step?', choices: ['Identify the numbers', 'Change the problem', 'Guess an answer'], correctChoice: 'Identify the numbers', explanation: 'Start by understanding the data in the different example.' });

  const operationStep = isFrench
    ? operation === 'addition' ? 'Aligne les rangs et regroupe les unités qui dépassent dix.'
      : operation === 'subtraction' ? (profile.requiresBorrow ? 'Échange une dizaine contre dix unités avant de soustraire la colonne.' : 'Soustrais colonne par colonne en gardant la valeur de chaque rang.')
      : operation === 'multiplication' ? 'Décompose en groupes ou produits partiels, puis additionne les résultats.'
      : operation === 'division' ? 'Partage en groupes égaux et vérifie avec diviseur × quotient + reste.'
      : 'Repère les données utiles et choisis une représentation adaptée.'
    : operation === 'addition' ? 'Align the place values and regroup units when they reach ten.'
      : operation === 'subtraction' ? (profile.requiresBorrow ? 'Exchange one ten for ten units before subtracting the column.' : 'Subtract column by column while keeping each place value.')
      : operation === 'multiplication' ? 'Use equal groups or partial products, then add the results.'
      : operation === 'division' ? 'Share into equal groups and check with divisor × quotient + remainder.'
      : 'Identify the useful data and choose a suitable representation.';

  return {
    concept: isFrench ? `Utilise la méthode de ${operationLabel} sur un exemple différent.` : `Use the ${operationLabel} method on a different example.`,
    teachingStrategy: isFrench ? `Exemple guidé · ${operationLabel}` : `Guided ${operationLabel} example`,
    similarProblem,
    animationSteps: [
      { title: isFrench ? 'Repérer' : 'Identify', equation: workedExpression, explanation: isFrench ? `Repère les nombres et l’opération de ${operationLabel}.` : `Identify the numbers and the ${operationLabel} operation.`, highlight: [workedExpression] },
      { title: isFrench ? 'Appliquer' : 'Apply', equation: workedExpression, explanation: operationStep, highlight: [workedExpression] },
      { title: isFrench ? 'Vérifier' : 'Check', equation: similarProblem, explanation: isFrench ? 'Vérifie le résultat de cet exemple différent avec l’opération inverse ou un comptage par groupes.' : 'Check this different example using the inverse operation or equal groups.', highlight: [similarProblem] },
    ],
    understandingCheck: check,
    method: isFrench ? `${operationStep} Exemple différent, puis retour à ton exercice.` : `${operationStep} Use a different example, then return to your exercise.`,
    retryPrompt: isFrench ? 'Retourne maintenant à ton exercice original et essaie-le seul.' : 'Now return to your original exercise and try it independently.',
  };
}

function buildGroupedRetryPracticeReuseMeta(
  prompt: string,
  responseLanguage: 'French' | 'English',
  schoolLevel?: string,
): GroupedRetryPracticeReuseMeta {
  return {
    operationType: detectOperationType(prompt).type,
    digitBand: getGroupedRetryPracticeDigitBand(prompt),
    responseLanguage,
    subjectId: GROUPED_RETRY_PRACTICE_SUBJECT_ID,
    schoolLevel,
  };
}

function getGroupedRetryExampleDigits(prompt: string): number {
  return analyzeExerciseProfile(prompt).digitBand;
}

function normalizeGroupedRetryPracticeExample(prompt: string, example: string): string {
  const profile = analyzeExerciseProfile(prompt);
  const validation = validateExampleOperationType(prompt, example);
  const fallback = generateProfileMatchedExample(profile);

  if (!validation.isValid) {
    return fallback;
  }

  return example;
}

function buildGroupedRetryPracticeContext(
  problem: ProblemSubmission,
  rowId?: string,
  profile?: GroupedRetryPracticeProfile
) {
  const selectedRows = selectedEvaluatedRowsForRetryPractice(problem, rowId);
  const geometrySignals = selectedRows
    .map(row => [row.prompt, row.relatedContext, row.sectionContext, row.feedback, row.explanation].filter(Boolean).join(' '))
    .join(' ')
    .toLowerCase();

  return {
    problemId: problem.id,
    title: problem.title,
    instructions: problem.instructions,
    answerType: problem.answerType,
    selectionMode: problem.selectionMode,
    requestedRowId: rowId,
    profile: {
      responseLanguage: profile?.responseLanguage || 'English',
      schoolLevel: profile?.schoolLevel || 'High School',
      country: profile?.country || 'your country',
      curriculum: profile?.curriculum || 'local curriculum',
      learningStyle: profile?.learningStyle || 'balanced',
    },
    wantsDiagram: /\b(rectangle|square|carr[ée]|triangle|circle|cercle|p[ée]rim[èe]tre|aire|surface|geometry|g[ée]om[ée]tr)/i.test(geometrySignals),
    selectedRows,
  };
}

function hasValidGroupedRetryPractice(payload: any): payload is GroupedRetryPractice {
  return !!payload &&
    typeof payload === 'object' &&
    typeof payload.concept === 'string' &&
    payload.concept.trim().length > 0 &&
    typeof payload.similarProblem === 'string' &&
    payload.similarProblem.trim().length > 0 &&
    typeof payload.method === 'string' &&
    payload.method.trim().length > 0 &&
    typeof payload.retryPrompt === 'string' &&
    payload.retryPrompt.trim().length > 0;
}

function parseGroupedRetryPractice(payload: any): GroupedRetryPractice | null {
  const parsed = payload?.retryPractice || payload?.groupedRetryPractice || payload;
  if (!hasValidGroupedRetryPractice(parsed)) return null;

  return {
    concept: parsed.concept.trim(),
    teachingStrategy: typeof parsed.teachingStrategy === 'string' ? parsed.teachingStrategy.trim() : undefined,
    similarProblem: parsed.similarProblem.trim(),
    diagram: parseRetryPracticeDiagram(parsed.diagram),
    learningStyleSupport: parseLearningStyleSupport(parsed.learningStyleSupport),
    animationSteps: parseAnimationSteps(parsed.animationSteps),
    understandingCheck: parseUnderstandingCheck(parsed.understandingCheck),
    method: parsed.method.trim(),
    retryPrompt: parsed.retryPrompt.trim(),
    commonMistake: typeof parsed.commonMistake === 'string' ? parsed.commonMistake.trim() : undefined,
    parentHelpHint: typeof parsed.parentHelpHint === 'string' ? parsed.parentHelpHint.trim() : undefined,
  };
}

function parseAnimationSteps(steps: any): GroupedRetryPractice['animationSteps'] | undefined {
  if (!Array.isArray(steps) || steps.length < 2 || steps.length > 6) return undefined;
  if (!steps.every((step: any) =>
    step && typeof step.title === 'string' && step.title.trim().length > 0 &&
    typeof step.equation === 'string' && step.equation.trim().length > 0 &&
    typeof step.explanation === 'string' && step.explanation.trim().length > 0
  )) return undefined;

  return steps.map((step: any) => {
      const equation = step.equation.trim();
      const highlight = Array.isArray(step.highlight)
        ? step.highlight.filter((value: unknown): value is string =>
            typeof value === 'string' && value.trim().length > 0 && equation.includes(value.trim())
          ).map((value: string) => value.trim())
        : [];
      return {
        title: step.title.trim(),
        equation,
        explanation: step.explanation.trim(),
        highlight,
      };
    });
}

function parseUnderstandingCheck(check: any): GroupedRetryPractice['understandingCheck'] | undefined {
  if (!check || typeof check !== 'object') return undefined;
  const question = typeof check.question === 'string' ? check.question.trim() : '';
  const choices = Array.isArray(check.choices)
    ? check.choices.filter((choice: unknown): choice is string => typeof choice === 'string' && choice.trim().length > 0)
        .map((choice: string) => choice.trim())
    : [];
  const correctChoice = typeof check.correctChoice === 'string' ? check.correctChoice.trim() : '';
  const explanation = typeof check.explanation === 'string' ? check.explanation.trim() : '';
  const normalizedChoices = choices.map((choice: string) => choice.toLocaleLowerCase().replace(/\s+/g, ' '));
  const hasDistinctChoices = new Set(normalizedChoices).size === 3;
  const isConcise = question.length <= 240 && choices.every((choice: string) => choice.length <= 100);
  if (!question || choices.length !== 3 || !hasDistinctChoices || !isConcise || !choices.includes(correctChoice) || !explanation) return undefined;
  return { question, choices, correctChoice, explanation };
}

function hasAdaptiveTeachingFlow(value: unknown): value is GroupedRetryPractice {
  if (!value || typeof value !== 'object') return false;
  const practice = value as GroupedRetryPractice;
  return Boolean(
    practice.animationSteps && practice.animationSteps.length >= 2 &&
    practice.understandingCheck
  );
}

function parseLearningStyleSupport(support: any): GroupedRetryPractice['learningStyleSupport'] | undefined {
  if (!support || typeof support !== 'object') return undefined;
  const allowedStyles = ['visual', 'auditory', 'kinesthetic', 'mixed'] as const;
  const style = typeof support.style === 'string' && allowedStyles.includes(support.style as any)
    ? support.style as NonNullable<GroupedRetryPractice['learningStyleSupport']>['style']
    : 'mixed';
  const title = typeof support.title === 'string' ? support.title.trim() : '';
  const content = typeof support.content === 'string' ? support.content.trim() : '';
  if (!title || !content) return undefined;

  return {
    style,
    title,
    content,
  };
}

function parseRetryPracticeDiagram(diagram: any): GroupedRetryPractice['diagram'] | undefined {
  if (!diagram || typeof diagram !== 'object') return undefined;
  const allowedTypes = ['rectangle', 'square', 'triangle', 'circle'];
  if (!allowedTypes.includes(diagram.type)) return undefined;

  const labels = Array.isArray(diagram.labels)
    ? diagram.labels
        .filter((label: unknown): label is string => typeof label === 'string' && label.trim().length > 0)
        .slice(0, 8)
        .map((label: string) => label.trim().slice(0, 12))
    : undefined;

  const dimensions = diagram.dimensions && typeof diagram.dimensions === 'object'
    ? Object.fromEntries(
        Object.entries(diagram.dimensions)
          .filter((entry): entry is [string, string] =>
            typeof entry[0] === 'string' &&
            typeof entry[1] === 'string' &&
            entry[0].trim().length > 0 &&
            entry[1].trim().length > 0
          )
          .slice(0, 8)
          .map(([key, value]) => [key.trim().slice(0, 20), value.trim().slice(0, 32)])
      )
    : undefined;

  return {
    type: diagram.type,
    labels: labels && labels.length > 0 ? labels : undefined,
    dimensions: dimensions && Object.keys(dimensions).length > 0 ? dimensions : undefined,
    caption: typeof diagram.caption === 'string' && diagram.caption.trim()
      ? diagram.caption.trim().slice(0, 120)
      : undefined,
  };
}

function shouldGradeRow(row: { selected?: boolean; evaluation?: unknown }, retryRowIds?: Set<string>): boolean {
  if (!row.selected) return false;
  return retryRowIds && retryRowIds.size > 0 ? retryRowIds.has((row as any).id) : true;
}

function selectedRowsForGroupedGrading(problem: ProblemSubmission, retryRowIds?: Set<string>) {
  return problem.sections.flatMap(section =>
    section.rows
      .filter(row => shouldGradeRow(row, retryRowIds))
      .map(row => ({
        sectionId: section.id,
        sectionTitle: section.title,
        originalSectionContext: section.context,
        rowId: row.id,
        label: row.label,
        originalAssertion: row.prompt,
        originalPrompt: row.prompt,
        originalRelatedContext: row.relatedContext,
        originalProblemSources: buildOriginalProblemSources(problem, section.context, row.relatedContext, row.prompt, row.label),
        answerType: row.answerType,
        rowKind: row.rowKind,
        requiresJustification: row.requiresJustification ?? problem.requiresJustification,
      }))
  );
}

function studentEvidenceForGroupedGrading(problem: ProblemSubmission, retryRowIds?: Set<string>) {
  return problem.sections.flatMap(section =>
    section.rows
      .filter(row => shouldGradeRow(row, retryRowIds))
      .map(row => ({
        rowId: row.id,
        label: row.label,
        selected: true,
        selectedOption: row.selectedOption,
        typedAnswer: row.studentAnswer || '',
        typedJustification: row.justification || '',
        extractedAttachmentText: (row.justificationAttachments || [])
          .filter(attachment =>
            attachment.extractionStatus === 'extracted' &&
            attachment.extractedText?.trim() &&
            isReliableJustificationOcr(attachment)
          )
          .map(attachment => ({
            filename: attachment.filename,
            text: attachment.extractedText,
            normalizedText: attachment.normalizedText,
            confidence: attachment.ocrConfidence,
          })),
        unreadableAttachments: (row.justificationAttachments || [])
          .filter(attachment => attachment.extractionStatus === 'failed' || !isReliableJustificationOcr(attachment))
          .map(attachment => ({
            filename: attachment.filename,
            error: attachment.error || (attachment.ocrWarnings || []).join(' ') || (
              typeof attachment.ocrConfidence === 'number' && attachment.ocrConfidence < 0.65
                ? 'OCR confidence is too low to use as definitive grading evidence.'
                : undefined
            ),
          })),
      }))
  );
}

function buildGroupedGradingContext(problem: ProblemSubmission, retryRowIds?: Set<string>) {
  return {
    problemId: problem.id,
    originalProblemContext: {
      title: problem.title,
      instructions: problem.instructions,
      rawText: problem.rawText,
      statement: problem.statement,
      sharedContext: problem.sharedContext,
      derivedGeometryContext: buildDerivedGeometryContext(problem, retryRowIds),
      selectedRows: selectedRowsForGroupedGrading(problem, retryRowIds),
    },
    studentAnswerEvidence: studentEvidenceForGroupedGrading(problem, retryRowIds),
  };
}

function parseLocaleNumber(value: string): number {
  return Number(value.replace(/\s/g, '').replace(',', '.'));
}

function extractNumbers(text?: string): number[] {
  if (!text) return [];
  return Array.from(text.matchAll(/-?\d+(?:[,.]\d+)?/g))
    .map(match => parseLocaleNumber(match[0]))
    .filter(Number.isFinite);
}

function nearlyEqual(a: number, b: number, tolerance = 0.01): boolean {
  return Math.abs(a - b) <= tolerance;
}

function normalizeTextForGeometry(text?: string): string {
  return cleanGroupedProblemDisplayText(text)
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10000) / 10000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',');
}

function parseVariablesFromGeometryText(text: string): Record<string, number> {
  const variables: Record<string, number> = {};
  Array.from(text.matchAll(/\b([a-z])\s*=\s*(-?\d+(?:[,.]\d+)?)/gi)).forEach(match => {
    variables[match[1].toLowerCase()] = parseLocaleNumber(match[2]);
  });
  return variables;
}

function evaluateLinearExpression(expression: string, variables: Record<string, number>): number | null {
  const compact = expression
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, '')
    .replace(/\*/g, '')
    .replace(/,/g, '.')
    .replace(/(?:cm|m|mm|km)$/i, '')
    .replace(/[.;]+$/g, '');

  if (!compact || /[^0-9a-z.+-]/i.test(compact)) return null;

  const terms = compact.replace(/-/g, '+-').split('+').filter(Boolean);
  if (terms.length === 0) return null;

  return terms.reduce<number | null>((sum, term) => {
    if (sum === null) return null;
    const variableMatch = term.match(/^(-?\d*(?:\.\d+)?)?([a-z])$/i);
    if (variableMatch) {
      const variable = variableMatch[2].toLowerCase();
      if (!(variable in variables)) return null;
      const coefficientText = variableMatch[1];
      const coefficient = coefficientText === '' || coefficientText === undefined
        ? 1
        : coefficientText === '-'
          ? -1
          : Number(coefficientText);
      return Number.isFinite(coefficient) ? sum + coefficient * variables[variable] : null;
    }

    const constant = Number(term);
    return Number.isFinite(constant) ? sum + constant : null;
  }, 0);
}

function parseDimensionsFromGeometryText(text: string, variables: Record<string, number>): Record<string, number> {
  const dimensions: Record<string, number> = {};
  const normalized = text
    .replace(/\bet\s+(?=[A-Z]{2}\s*=)/g, '; ')
    .replace(/\band\s+(?=[A-Z]{2}\s*=)/gi, '; ');

  normalized.split(/[;\n]/).forEach(part => {
    const match = part.match(/\b([A-Z]{2})\s*=\s*([^;.]+)/);
    if (!match) return;
    const value = evaluateLinearExpression(match[2], variables);
    if (value !== null) dimensions[match[1].toUpperCase()] = value;
  });

  return dimensions;
}

function parseShapesFromGeometryText(text: string): Record<string, 'rectangle' | 'square'> {
  const shapes: Record<string, 'rectangle' | 'square'> = {};
  Array.from(text.matchAll(/\brectangle\s+([A-Z]{4})\b/gi)).forEach(match => {
    shapes[match[1].toUpperCase()] = 'rectangle';
  });
  Array.from(text.matchAll(/\bcarr[ée]e?\s+([A-Z]{4})\b/gi)).forEach(match => {
    shapes[match[1].toUpperCase()] = 'square';
  });
  Array.from(text.matchAll(/\bsquare\s+([A-Z]{4})\b/gi)).forEach(match => {
    shapes[match[1].toUpperCase()] = 'square';
  });
  return shapes;
}

function dimensionValue(dimensions: Record<string, number>, segment: string): number | undefined {
  const key = segment.toUpperCase();
  const reversed = key.split('').reverse().join('');
  return dimensions[key] ?? dimensions[reversed];
}

function adjacentSegments(shapeName: string): string[] {
  const letters = shapeName.toUpperCase().split('');
  return letters.map((letter, index) => `${letter}${letters[(index + 1) % letters.length]}`);
}

function squareSide(shapeName: string, dimensions: Record<string, number>): number | null {
  for (const segment of adjacentSegments(shapeName)) {
    const value = dimensionValue(dimensions, segment);
    if (typeof value === 'number') return value;
  }
  return null;
}

function rectangleSides(shapeName: string, dimensions: Record<string, number>): [number, number] | null {
  const values = adjacentSegments(shapeName)
    .map(segment => dimensionValue(dimensions, segment))
    .filter((value): value is number => typeof value === 'number');

  const unique = values.filter((value, index) =>
    values.findIndex(candidate => nearlyEqual(candidate, value)) === index
  );
  return unique.length >= 2 ? [unique[0], unique[1]] : null;
}

function perimeterForShape(
  shapeName: string,
  shapeKind: 'rectangle' | 'square',
  dimensions: Record<string, number>
): number | null {
  if (shapeKind === 'square') {
    const side = squareSide(shapeName, dimensions);
    return side === null ? null : 4 * side;
  }

  const sides = rectangleSides(shapeName, dimensions);
  return sides === null ? null : 2 * (sides[0] + sides[1]);
}

function geometrySourcesForRow(problem: ProblemSubmission, sectionContext?: string, row?: ProblemRow): string {
  return [
    problem.rawText,
    problem.statement,
    problem.sharedContext,
    sectionContext,
    row?.relatedContext,
    row?.prompt,
  ]
    .filter((source): source is string => !!source?.trim())
    .map(normalizeTextForGeometry)
    .join('\n');
}

function buildGeometryModel(text: string) {
  const variables = parseVariablesFromGeometryText(text);
  const dimensions = parseDimensionsFromGeometryText(text, variables);
  const shapes = parseShapesFromGeometryText(text);
  const perimeters = Object.fromEntries(
    Object.entries(shapes)
      .map(([name, kind]) => [name, perimeterForShape(name, kind, dimensions)] as const)
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
  );

  return { variables, dimensions, shapes, perimeters };
}

function parseNumericStudentAnswer(answer?: string): number | null {
  if (!answer) return null;
  const match = answer.match(/-?\d+(?:[,.]\d+)?/);
  return match ? parseLocaleNumber(match[0]) : null;
}

function parseYesNoStudentAnswer(answer?: string): boolean | null {
  if (!answer) return null;
  const normalized = stripAccents(answer.toLowerCase());
  if (/\b(oui|yes|egal|egaux|equal|same)\b/.test(normalized)) return true;
  if (/\b(non|no|different|pas egaux|ne sont pas)\b/.test(normalized)) return false;
  return null;
}

function shapeNamesInPrompt(prompt: string, shapes: Record<string, 'rectangle' | 'square'>): string[] {
  const names = Object.keys(shapes);
  return names.filter(name => prompt.includes(name));
}

function expectedGeometryValueForRow(problem: ProblemSubmission, sectionContext: string | undefined, row: ProblemRow):
  | { kind: 'number'; expected: number; explanation: string }
  | { kind: 'boolean'; expected: boolean; explanation: string }
  | null {
  if (row.rowKind && row.rowKind !== 'calculation' && row.rowKind !== 'text') return null;

  const prompt = normalizeTextForGeometry(row.prompt);
  const normalizedPrompt = stripAccents(prompt.toLowerCase());
  const model = buildGeometryModel(geometrySourcesForRow(problem, sectionContext, row));

  const segmentMatch = prompt.match(/\b(?:calculer|calculate)\s+([A-Z]{2})\b/i);
  if (segmentMatch) {
    const segment = segmentMatch[1].toUpperCase();
    const expected = dimensionValue(model.dimensions, segment);
    if (typeof expected === 'number') {
      return {
        kind: 'number',
        expected,
        explanation: `${segment} = ${formatNumber(expected)} cm.`,
      };
    }
  }

  if (/\bperim/.test(normalizedPrompt) && /\b(carre|square)\b/.test(normalizedPrompt)) {
    const explicitShape = shapeNamesInPrompt(prompt, model.shapes)
      .find(name => model.shapes[name] === 'square');
    const squareName = explicitShape || Object.entries(model.shapes).find(([, kind]) => kind === 'square')?.[0];
    if (!squareName) return null;
    const expected = model.perimeters[squareName];
    const side = squareSide(squareName, model.dimensions);
    if (typeof expected === 'number' && side !== null) {
      return {
        kind: 'number',
        expected,
        explanation: `Le côté du carré ${squareName} vaut ${formatNumber(side)} cm, donc son périmètre vaut 4 × ${formatNumber(side)} = ${formatNumber(expected)} cm.`,
      };
    }
  }

  if (/\bperim/.test(normalizedPrompt) && /\begaux?\b/.test(normalizedPrompt)) {
    const names = shapeNamesInPrompt(prompt, model.shapes);
    if (names.length >= 2 && names.every(name => typeof model.perimeters[name] === 'number')) {
      const [first, second] = names;
      const expected = nearlyEqual(model.perimeters[first], model.perimeters[second]);
      return {
        kind: 'boolean',
        expected,
        explanation: `P(${first}) = ${formatNumber(model.perimeters[first])} cm et P(${second}) = ${formatNumber(model.perimeters[second])} cm.`,
      };
    }
  }

  return null;
}

function deterministicGeometryEvaluationForRow(
  problem: ProblemSubmission,
  sectionContext: string | undefined,
  row: ProblemRow,
  language: string
): ProblemRowEvaluation | null {
  const expected = expectedGeometryValueForRow(problem, sectionContext, row);
  if (!expected) return null;

  if (expected.kind === 'number') {
    const submitted = parseNumericStudentAnswer(row.studentAnswer);
    if (submitted === null) return null;
    const isCorrect = nearlyEqual(submitted, expected.expected);
    const correctAnswer = `${formatNumber(expected.expected)} cm`;
    return {
      selectedAnswer: row.studentAnswer || '',
      correctAnswer,
      isCorrect,
      justificationProvided: true,
      justificationSufficient: true,
      status: isCorrect ? 'correct' : 'incorrect',
      score: isCorrect ? 1 : 0,
      feedback: isCorrect
        ? (language === 'fr' ? `Correct : ${expected.explanation}` : `Correct: ${expected.explanation}`)
        : (language === 'fr'
          ? `Ce n'est pas la bonne valeur. ${expected.explanation}`
          : `That is not the correct value. ${expected.explanation}`),
      explanation: expected.explanation,
    };
  }

  const submitted = parseYesNoStudentAnswer(row.studentAnswer);
  if (submitted === null) return null;
  const isCorrect = submitted === expected.expected;
  return {
    selectedAnswer: row.studentAnswer || '',
    correctAnswer: expected.expected ? 'Oui' : 'Non',
    isCorrect,
    justificationProvided: true,
    justificationSufficient: true,
    status: isCorrect ? 'correct' : 'incorrect',
    score: isCorrect ? 1 : 0,
    feedback: isCorrect
      ? (language === 'fr' ? `Correct : ${expected.explanation}` : `Correct: ${expected.explanation}`)
      : (language === 'fr'
        ? `Ce n'est pas la bonne réponse. ${expected.explanation}`
        : `That is not the correct answer. ${expected.explanation}`),
    explanation: expected.explanation,
  };
}

function buildDeterministicGeometryEvaluationPayload(
  problem: ProblemSubmission,
  language: string,
  retryRowIds?: Set<string>
): Partial<ProblemSubmission> | null {
  const sections = problem.sections
    .map(section => ({
      id: section.id,
      rows: section.rows
        .filter(row => shouldGradeRow(row, retryRowIds))
        .map(row => ({
          id: row.id,
          label: row.label,
          evaluation: deterministicGeometryEvaluationForRow(problem, section.context, row, language),
        }))
        .filter((row): row is { id: string; label: string; evaluation: ProblemRowEvaluation } => !!row.evaluation),
    }))
    .filter(section => section.rows.length > 0);

  if (sections.length === 0) return null;

  return {
    status: 'evaluated',
    overallFeedback: language === 'fr'
      ? 'Correction locale appliquée pour les calculs de géométrie reconnus.'
      : 'Local grading applied for recognized geometry calculations.',
    missingAnswers: [],
    sections: sections as unknown as ProblemSubmission['sections'],
  };
}

function targetGroupedRowCount(problem: ProblemSubmission, retryRowIds?: Set<string>): number {
  return problem.sections.reduce((count, section) =>
    count + section.rows.filter(row => shouldGradeRow(row, retryRowIds)).length,
  0);
}

function mergeDeterministicGeometryEvaluations(problem: ProblemSubmission, payload: any, language: string): any {
  if (problem.type !== 'grouped_problem') return payload;
  const deterministic = buildDeterministicGeometryEvaluationPayload(problem, language);
  if (!deterministic?.sections) return payload;

  const byRow = new Map<string, any>();
  deterministic.sections.forEach(section => {
    section.rows.forEach(row => {
      byRow.set(String(row.id), { ...row, sectionId: section.id });
      if (row.label) byRow.set(String(row.label), { ...row, sectionId: section.id });
    });
  });
  const usedRows = new Set<string>();
  const payloadSectionIds = new Set((payload.sections || []).map((section: any) => section.id));

  return {
    ...payload,
    sections: (payload.sections || []).map((section: any) => ({
      ...section,
      rows: [
        ...(section.rows || []).map((row: any) => {
          const deterministicRow = byRow.get(String(row.id)) || byRow.get(String(row.label));
          if (deterministicRow) {
            usedRows.add(String(deterministicRow.id));
            return deterministicRow;
          }
          return row;
        }),
        ...Array.from(byRow.values()).filter(row => {
          const shouldAppend = row.sectionId === section.id && !usedRows.has(String(row.id));
          if (shouldAppend) usedRows.add(String(row.id));
          return shouldAppend;
        }),
      ],
    })).concat(
      (deterministic.sections || [])
        .filter(section => !payloadSectionIds.has(section.id))
        .map(section => ({
          id: section.id,
          rows: section.rows,
        }))
    ),
  };
}

function deterministicEvaluationRowIds(payload: Partial<ProblemSubmission> | null): Set<string> {
  return new Set((payload?.sections || []).flatMap(section =>
    (section.rows || []).map(row => row.id)
  ));
}

function rowsToGrade(problem: ProblemSubmission, retryRowIds?: Set<string>): ProblemRow[] {
  return problem.sections.flatMap(section => section.rows.filter(row => shouldGradeRow(row, retryRowIds)));
}

function unsupportedRowIdsForAi(problem: ProblemSubmission, deterministicPayload: Partial<ProblemSubmission> | null, retryRowIds?: Set<string>): Set<string> {
  const deterministicIds = deterministicEvaluationRowIds(deterministicPayload);
  return new Set(rowsToGrade(problem, retryRowIds)
    .filter(row => !deterministicIds.has(row.id))
    .map(row => row.id));
}

function feedbackOnlyComplainsAboutMissingJustification(evaluation: ProblemRowEvaluation): boolean {
  const text = [
    evaluation.feedback,
    evaluation.explanation,
  ].filter(Boolean).join(' ');
  if (!text.trim()) return false;
  const normalized = stripAccents(text.toLowerCase());
  return /(justification|preuve|evidence|proof|explain|explication)/.test(normalized) &&
    /(missing|absent|provided|requires?|necessaire|necessite|manque|aucune|no\s+justification|sans\s+justification)/.test(normalized);
}

function typedAnswerMatchesEvaluationCorrectAnswer(row: ProblemRow, evaluation: ProblemRowEvaluation): boolean | null {
  const typedNumeric = parseNumericStudentAnswer(row.studentAnswer);
  const expectedNumeric = parseNumericStudentAnswer(evaluation.correctAnswer);
  if (typedNumeric !== null && expectedNumeric !== null) {
    return nearlyEqual(typedNumeric, expectedNumeric);
  }

  const typedYesNo = parseYesNoStudentAnswer(row.studentAnswer);
  const expectedYesNo = parseYesNoStudentAnswer(evaluation.correctAnswer);
  if (typedYesNo !== null && expectedYesNo !== null) {
    return typedYesNo === expectedYesNo;
  }

  return null;
}

function normalizeNoEvidenceNeededMultipartEvaluations(problem: ProblemSubmission, payload: any): any {
  if (problem.type !== 'grouped_problem') return payload;

  const rowsByKey = new Map<string, ProblemRow>();
  problem.sections.forEach(section => {
    section.rows.forEach(row => {
      rowsByKey.set(row.id, row);
      if (row.label) rowsByKey.set(row.label, row);
    });
  });

  return {
    ...payload,
    sections: (payload.sections || []).map((section: any) => ({
      ...section,
      rows: (section.rows || []).map((evaluationRow: any) => {
        const originalRow = rowsByKey.get(evaluationRow.id) || rowsByKey.get(String(evaluationRow.label));
        const evaluation = evaluationRow.evaluation as ProblemRowEvaluation | undefined;
        const requiresProof = originalRow?.rowKind === 'construction' || originalRow?.requiresJustification === true;
        const isNoProofAnswerRow =
          originalRow &&
          !requiresProof &&
          (originalRow.rowKind === 'calculation' || originalRow.rowKind === 'text' || !originalRow.rowKind);
        const canNormalize =
          evaluation &&
          isNoProofAnswerRow &&
          evaluation.isCorrect === true &&
          evaluation.status !== 'correct';

        if (canNormalize) {
          return {
            ...evaluationRow,
            evaluation: {
              ...evaluation,
              status: 'correct',
              justificationProvided: true,
              justificationSufficient: true,
              score: typeof evaluation.score === 'number' && evaluation.score > 0 ? 1 : evaluation.score ?? 1,
            },
          };
        }

        const shouldRemoveMissingJustificationPartial =
          evaluation &&
          isNoProofAnswerRow &&
          (evaluation.status === 'partial' || evaluation.status === 'incomplete') &&
          feedbackOnlyComplainsAboutMissingJustification(evaluation);

        if (!shouldRemoveMissingJustificationPartial || !originalRow || !evaluation) {
          return evaluationRow;
        }

        const answerMatches = typedAnswerMatchesEvaluationCorrectAnswer(originalRow, evaluation);
        if (answerMatches === true || evaluation.isCorrect === true) {
          return {
            ...evaluationRow,
            evaluation: {
              ...evaluation,
              isCorrect: true,
              status: 'correct',
              justificationProvided: true,
              justificationSufficient: true,
              score: 1,
            },
          };
        }

        if (answerMatches === false || evaluation.isCorrect === false) {
          return {
            ...evaluationRow,
            evaluation: {
              ...evaluation,
              isCorrect: false,
              status: 'incorrect',
              justificationProvided: true,
              justificationSufficient: true,
              score: 0,
            },
          };
        }

        return {
          ...evaluationRow,
          evaluation: {
            ...evaluation,
            justificationProvided: true,
            justificationSufficient: true,
          },
        };
      }),
    })),
  };
}

function buildDerivedGeometryContext(problem: ProblemSubmission, retryRowIds?: Set<string>): string | undefined {
  const text = problem.sections.flatMap(section =>
    section.rows
      .filter(row => shouldGradeRow(row, retryRowIds))
      .map(row => geometrySourcesForRow(problem, section.context, row))
  ).join('\n');
  const model = buildGeometryModel(text);
  const parts = [
    ...Object.entries(model.variables).map(([key, value]) => `${key} = ${formatNumber(value)}`),
    ...Object.entries(model.dimensions).map(([key, value]) => `${key} = ${formatNumber(value)}`),
    ...Object.entries(model.perimeters).map(([key, value]) => `P(${key}) = ${formatNumber(value)}`),
  ];

  return parts.length > 0 ? [...new Set(parts)].join('; ') : undefined;
}

function trimSourceBeforeAssertion(source: string, prompt: string, label?: string): string {
  const promptIndex = source.indexOf(prompt);
  if (promptIndex > 0) return source.slice(0, promptIndex);

  if (label) {
    const assertionPattern = new RegExp(`\\bAffirmation\\s+${label}\\b`, 'i');
    const assertionIndex = source.search(assertionPattern);
    if (assertionIndex > 0) return source.slice(0, assertionIndex);
  }

  return source;
}

function hasUsefulNumericContext(text?: string): boolean {
  return extractNumbers(text).length >= 2;
}

function removeOneAssertedValue(numbers: number[], assertedValue: number): number[] {
  const index = numbers.findIndex(value => nearlyEqual(value, assertedValue));
  if (index === -1) return numbers;
  return numbers.filter((_, numberIndex) => numberIndex !== index);
}

function meanMatchesAssertedValue(numbers: number[], assertedValue: number): boolean {
  if (numbers.length < 2) return false;

  const mean = numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
  if (nearlyEqual(mean, assertedValue)) return true;

  // Raw OCR often includes exercise numbers or later assertion values. Use a
  // contiguous run so original value lists embedded in a full problem still work.
  for (let start = 0; start < numbers.length; start += 1) {
    for (let end = start + 3; end <= Math.min(numbers.length, start + 12); end += 1) {
      const window = numbers.slice(start, end);
      const windowMean = window.reduce((sum, value) => sum + value, 0) / window.length;
      if (nearlyEqual(windowMean, assertedValue)) return true;
    }
  }

  return false;
}

function buildOriginalProblemSources(
  problem: ProblemSubmission,
  sectionContext?: string,
  rowRelatedContext?: string,
  prompt?: string,
  label?: string
): string[] {
  const rawSources = [
    sectionContext,
    rowRelatedContext,
    problem.sharedContext,
    problem.statement,
    problem.rawText,
  ];

  return [...new Set(rawSources
    .filter((source): source is string => !!source?.trim())
    .map(source => prompt ? trimSourceBeforeAssertion(source, prompt, label) : source)
    .filter(source => source.trim().length > 0))];
}

function meanAssertionTruthFromSources(sources: string[], prompt: string): boolean | null {
  if (!/\b(moyenne|mean)\b/i.test(prompt)) return null;

  const promptNumbers = extractNumbers(prompt);
  if (promptNumbers.length === 0) return null;
  const assertedValue = promptNumbers[promptNumbers.length - 1];
  const candidateResults = sources
    .map(source => extractNumbers(source))
    .map(numbers => removeOneAssertedValue(numbers, assertedValue))
    .filter(numbers => numbers.length >= 2)
    .map(numbers => meanMatchesAssertedValue(numbers, assertedValue));

  if (candidateResults.some(Boolean)) return true;
  if (candidateResults.length > 0) return false;
  return null;
}

function rowHasJustificationEvidence(problem: ProblemSubmission, rowId: string, label?: string): boolean {
  return problem.sections.some(section =>
    section.rows.some(row =>
      row.selected &&
      (row.id === rowId || (label && row.label === label)) &&
      (!!row.justification?.trim() ||
        (row.justificationAttachments || []).some(attachment =>
          attachment.extractionStatus === 'extracted' &&
          !!attachment.extractedText?.trim() &&
          isReliableJustificationOcr(attachment)
        ))
    )
  );
}

function isReliableJustificationOcr(attachment: {
  extractedText?: string;
  normalizedText?: string;
  ocrConfidence?: number;
  ocrWarnings?: string[];
}): boolean {
  const text = attachment.normalizedText || attachment.extractedText || '';
  const warnings = (attachment.ocrWarnings || []).join(' ').toLowerCase();
  if (!text.trim()) return false;
  if (typeof attachment.ocrConfidence === 'number' && attachment.ocrConfidence < 0.65) return false;
  if (/\?/.test(text)) return false;
  if (/inconsistent|incoh[ée]rent|uncertain|low confidence|faible confiance|à vérifier|a verifier/.test(warnings)) return false;
  return true;
}

function rowStudentEvidenceTexts(problem: ProblemSubmission, rowId: string, label?: string): string[] {
  return problem.sections.flatMap(section =>
    section.rows
      .filter(row => row.selected && (row.id === rowId || (label && row.label === label)))
      .flatMap(row => [
        row.justification,
        ...(row.justificationAttachments || []).map(attachment => attachment.extractedText),
      ])
      .filter((text): text is string => !!text?.trim())
  );
}

function evaluationClaimsAssertionFalse(evaluation: any): boolean {
  const text = [evaluation?.feedback, evaluation?.explanation, evaluation?.correctAnswer]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return /\bfalse\b|\bfausse\b|\bfaux\b|ne pas sélectionner|do not select/.test(text);
}

function evidenceHasArithmeticInconsistency(texts: string[]): boolean {
  return texts.some(text => {
    const firstEquation = text.match(/((?:-?\d+(?:[,.]\d+)?\s*[+]\s*)+-?\d+(?:[,.]\d+)?)\s*[:=]\s*(-?\d+(?:[,.]\d+)?)/);
    if (!firstEquation) return false;

    const addends = extractNumbers(firstEquation[1]);
    const expectedSum = parseLocaleNumber(firstEquation[2]);
    if (addends.length < 2 || !Number.isFinite(expectedSum)) return false;

    const actualSum = addends.reduce((sum, value) => sum + value, 0);
    return !nearlyEqual(actualSum, expectedSum);
  });
}

function enforceDeterministicSelectedAssertionTruth(problem: ProblemSubmission, payload: any): any {
  const selectedRows = new Map<string, { sources: string[]; prompt: string; label: string }>();
  problem.sections.forEach(section => {
    section.rows.forEach(row => {
      if (row.selected) {
        const value = {
          sources: buildOriginalProblemSources(problem, section.context, row.relatedContext, row.prompt, row.label),
          prompt: row.prompt,
          label: row.label,
        };
        selectedRows.set(row.id, value);
        selectedRows.set(row.label, value);
      }
    });
  });

  return {
    ...payload,
    sections: (payload.sections || []).map((section: any) => ({
      ...section,
      rows: (section.rows || []).map((row: any) => {
        const source = selectedRows.get(row.id) || selectedRows.get(String(row.label));
        const evaluation = row.evaluation;
        if (!source || !evaluation) return row;

        const truth = meanAssertionTruthFromSources(source.sources, source.prompt);
        if (truth !== true || evaluation.status !== 'incorrect') {
          const evidenceTexts = rowStudentEvidenceTexts(problem, row.id, String(row.label));
          const shouldNeutralizeOcrBasedFalseClaim =
            truth === null &&
            evaluation.status === 'incorrect' &&
            rowHasJustificationEvidence(problem, row.id, String(row.label)) &&
            evaluationClaimsAssertionFalse(evaluation) &&
            evidenceHasArithmeticInconsistency(evidenceTexts);

          if (!shouldNeutralizeOcrBasedFalseClaim) return row;

          return {
            ...row,
            evaluation: {
              ...evaluation,
              isCorrect: undefined,
              justificationProvided: true,
              justificationSufficient: false,
              status: 'partial',
              score: 0.5,
              feedback: 'La justification lue par OCR semble incohérente ou incomplète. Vérifie l’image ou réessaie avec une photo plus lisible.',
              explanation: 'Je ne peux pas conclure que l’affirmation originale est fausse à partir d’une justification OCR incohérente.',
            },
          };
        }

        const hasEvidence = rowHasJustificationEvidence(problem, row.id, String(row.label));
        return {
          ...row,
          evaluation: {
            ...evaluation,
            selectedAnswer: evaluation.selectedAnswer || 'Sélectionnée',
            correctAnswer: evaluation.correctAnswer || 'Sélectionner cette affirmation',
            isCorrect: true,
            justificationProvided: hasEvidence,
            justificationSufficient: hasEvidence ? true : evaluation.justificationSufficient,
            status: hasEvidence ? 'correct' : 'partial',
            score: hasEvidence ? 1 : evaluation.score,
            feedback: hasEvidence
              ? 'Affirmation sélectionnée correcte. La vérité de l’affirmation a été vérifiée avec les données originales du problème.'
              : 'Affirmation sélectionnée correcte, mais une justification lisible est nécessaire.',
            explanation: 'Pour cette affirmation, la correction utilise les nombres du problème original, pas les nombres éventuellement mal lus dans la justification.',
          },
        };
      }),
    })),
  };
}

function fallbackContextForExtractedSection(fallback: ProblemSubmission, sectionIndex: number): string | undefined {
  return fallback.sections[sectionIndex]?.context ||
    fallback.sections[sectionIndex]?.rows.find(row => hasUsefulNumericContext(row.relatedContext))?.relatedContext ||
    fallback.sharedContext ||
    fallback.rawText;
}

function cleanExtractedField(value?: string): string | undefined {
  const cleaned = cleanGroupedProblemDisplayText(value);
  return cleaned || undefined;
}

function firstPartieLine(value?: string): string | undefined {
  const cleaned = cleanExtractedField(value);
  return cleaned?.split('\n').map(line => line.trim()).find(line => /^PARTIE\s+[A-Z]\s*:/i.test(line));
}

function cleanExtractedRowPrompt(value?: string): string {
  const cleaned = cleanGroupedProblemDisplayText(value);
  const numberedMatches = [...cleaned.matchAll(/(?:^|\n)\s*(\d+)\s*[\).]\s*([^\n]+)/g)];
  if (numberedMatches.length > 0) {
    return numberedMatches[numberedMatches.length - 1][2].replace(/\s+/g, ' ').trim();
  }
  const lines = cleaned.split('\n').map(line => line.trim()).filter(Boolean);
  return lines[lines.length - 1] || cleaned;
}

function mergeExtractedProblem(fallback: ProblemSubmission, aiPayload: any): ProblemSubmission {
  const extracted = aiPayload?.problemSubmission || aiPayload;
  if (!extracted || !['grouped_choice_problem', 'grouped_problem'].includes(extracted.responseType)) return fallback;
  const isMultipart = extracted.responseType === 'grouped_problem';
  const sharedContext = isMultipart
    ? cleanExtractedField(fallback.sharedContext || extracted.sharedContext || extracted.context)
    : cleanExtractedField(extracted.sharedContext || extracted.context || fallback.sharedContext);

  return {
    ...fallback,
    type: extracted.responseType,
    title: cleanExtractedField(extracted.title) || fallback.title,
    statement: extracted.problemStatement || extracted.statement || fallback.statement,
    instructions: cleanExtractedField(extracted.instructions) || fallback.instructions,
    sharedContext,
    answerType: extracted.answerType || fallback.answerType,
    selectionMode: isMultipart ? undefined : 'select_correct',
    requiresJustification: isMultipart ? false : (extracted.requiresJustification ?? fallback.requiresJustification),
    sections: Array.isArray(extracted.sections) && extracted.sections.length > 0
      ? extracted.sections.map((section: any, sectionIndex: number) => ({
          id: section.id || `${fallback.id}-section-${sectionIndex + 1}`,
          title: isMultipart
            ? (firstPartieLine(section.title || section.context || section.sharedContext) || cleanExtractedField(section.title))
            : cleanExtractedField(section.title),
          label: section.label,
          context: isMultipart
            ? (firstPartieLine(section.context || section.sharedContext || section.title) || fallback.sections[sectionIndex]?.context)
            : hasUsefulNumericContext(section.context || section.sharedContext)
              ? cleanExtractedField(section.context || section.sharedContext)
              : cleanExtractedField(fallbackContextForExtractedSection(fallback, sectionIndex)),
          rows: (section.rows || section.questions || section.assertions || []).map((row: any, rowIndex: number) => ({
            id: row.id || `${fallback.id}-row-${sectionIndex + 1}-${row.label || rowIndex + 1}`,
            label: String(row.label || rowIndex + 1),
            prompt: isMultipart
              ? cleanExtractedRowPrompt(row.prompt || row.statement || row.question || '')
              : cleanExtractedField(row.prompt || row.statement || row.question) || '',
            relatedContext: isMultipart
              ? (firstPartieLine(section.context || section.sharedContext || section.title) || fallback.sections[sectionIndex]?.context)
              : hasUsefulNumericContext(row.relatedContext || section.context)
                ? cleanExtractedField(row.relatedContext || section.context)
                : cleanExtractedField(fallbackContextForExtractedSection(fallback, sectionIndex)),
            answerType: row.answerType || extracted.answerType || fallback.answerType || (isMultipart ? 'text' : 'true_false'),
            rowKind: row.rowKind || (isMultipart ? 'text' : 'choice'),
            options: row.options || extracted.options || (extracted.answerType === 'true_false' ? ['Vrai', 'Faux'] : []),
            requiresJustification: row.requiresJustification ?? (isMultipart ? row.rowKind === 'construction' : extracted.requiresJustification ?? fallback.requiresJustification),
          })).filter((row: any) => row.prompt),
        })).filter((section: any) => section.rows.length > 0)
      : fallback.sections,
    keepGrouped: true,
    status: 'awaiting_student_answer',
    updatedAt: new Date().toISOString(),
  };
}

function groupedGradingError(problem: ProblemSubmission, message: string): ProblemSubmission {
  return {
    ...problem,
    status: 'error',
    error: message,
    updatedAt: new Date().toISOString(),
  };
}

function getGroupedGradingUnavailableMessage(language: string): string {
  return language === 'fr'
    ? 'Le service de correction n’a pas renvoyé une correction groupée exploitable. Tes réponses sont conservées, tu peux réessayer.'
    : 'The grading service did not return a usable grouped correction. Your answers are saved, and you can try again.';
}

function hasValidGroupedEvaluation(payload: any): boolean {
  if (!payload || !Array.isArray(payload.sections)) return false;

  return payload.sections.some((section: any) =>
    Array.isArray(section?.rows) &&
    section.rows.some((row: any) => {
      const evaluation = row?.evaluation;
      return evaluation &&
        typeof evaluation === 'object' &&
        typeof evaluation.status === 'string';
    })
  );
}

function selectedRowIds(problem: ProblemSubmission): Set<string> {
  return new Set(
    problem.sections.flatMap(section =>
      section.rows.filter(row => row.selected).map(row => row.id)
    )
  );
}

function selectedRowLabels(problem: ProblemSubmission): Set<string> {
  return new Set(
    problem.sections.flatMap(section =>
      section.rows.filter(row => row.selected).map(row => row.label)
    )
  );
}

function filterEvaluationToSelectedRows(problem: ProblemSubmission, payload: any): any {
  const ids = selectedRowIds(problem);
  const labels = selectedRowLabels(problem);

  return {
    ...payload,
    missingAnswers: [],
    sections: (payload.sections || [])
      .map((section: any) => ({
        ...section,
        rows: (section.rows || []).filter((row: any) =>
          ids.has(row.id) || labels.has(String(row.label))
        ),
      }))
      .filter((section: any) => section.rows.length > 0),
  };
}

function applyValidGroupedEvaluation(
  problem: ProblemSubmission,
  parsed: any,
  language: string
): ProblemSubmission {
  const deterministicGeometryPayload = problem.type === 'grouped_problem'
    ? buildDeterministicGeometryEvaluationPayload(problem, language)
    : null;
  const deterministicRowCount = deterministicGeometryPayload?.sections?.reduce((count, section) => count + section.rows.length, 0) || 0;
  const allRowsHaveDeterministicGrades =
    deterministicRowCount > 0 && deterministicRowCount === targetGroupedRowCount(problem);

  if (!hasValidGroupedEvaluation(parsed)) {
    if (allRowsHaveDeterministicGrades && deterministicGeometryPayload) {
      return applyGroupedEvaluation(problem, deterministicGeometryPayload);
    }
    return groupedGradingError(problem, getGroupedGradingUnavailableMessage(language));
  }

  const selectedOnly = filterEvaluationToSelectedRows(problem, parsed);
  if (!hasValidGroupedEvaluation(selectedOnly)) {
    if (allRowsHaveDeterministicGrades && deterministicGeometryPayload) {
      return applyGroupedEvaluation(problem, deterministicGeometryPayload);
    }
    return groupedGradingError(problem, getGroupedGradingUnavailableMessage(language));
  }

  return applyGroupedEvaluation(
    problem,
    problem.type === 'grouped_problem'
      ? normalizeNoEvidenceNeededMultipartEvaluations(
          problem,
          mergeDeterministicGeometryEvaluations(problem, selectedOnly, language)
        )
      : enforceDeterministicSelectedAssertionTruth(problem, selectedOnly)
  );
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = globalThis.setTimeout(() => {
      reject(new Error('GROUPED_GRADING_TIMEOUT'));
    }, timeoutMs);

    promise
      .then(value => {
        globalThis.clearTimeout(timeoutId);
        resolve(value);
      })
      .catch(error => {
        globalThis.clearTimeout(timeoutId);
        reject(error);
      });
  });
}

export async function extractProblemSubmission(input: {
  rawText: string;
  attachments?: ProblemSubmission['attachments'];
  selectedModelId: string;
  language: string;
}): Promise<ProblemSubmission> {
  const fallback = createProblemSubmissionFromText({
    rawText: input.rawText,
    attachments: input.attachments,
    extractedText: input.rawText,
  });

  try {
    const customPrompt = await loadGroupedProblemExtractionPrompt();

    const { data, error } = await supabase.functions.invoke('ai-chat', {
      body: {
        message: `Extract this grouped homework problem. Return only the required JSON.\n\n${input.rawText}`,
        modelId: input.selectedModelId,
        isUnified: true,
        language: input.language,
        customPrompt,
        problemContext: fallback,
        maxTokens: 2500,
      },
    });

    if (error || !data) return fallback;
    const parsed = extractJsonObject(data.problemSubmission || data.content || data);
    return mergeExtractedProblem(fallback, parsed);
  } catch (error) {
    console.warn('[problemSubmissionService] Problem extraction AI failed, using heuristic fallback:', error);
    return fallback;
  }
}

export async function gradeGroupedProblem(input: {
  problem: ProblemSubmission;
  payload: GroupedAnswerPayload;
  selectedModelId: string;
  language: string;
}): Promise<ProblemSubmission> {
  const answeredProblem = applyGroupedAnswers(input.problem, input.payload);
  const retryRowIds = input.payload.isRetry ? new Set(input.payload.retryRowIds || []) : undefined;
  const deterministicGeometryPayload = answeredProblem.type === 'grouped_problem'
    ? buildDeterministicGeometryEvaluationPayload(answeredProblem, input.language, retryRowIds)
    : null;
  const deterministicRowCount = deterministicGeometryPayload?.sections?.reduce((count, section) => count + section.rows.length, 0) || 0;
  const allTargetRowsHaveDeterministicGrades =
    deterministicRowCount > 0 && deterministicRowCount === targetGroupedRowCount(answeredProblem, retryRowIds);
  const aiRowIds = answeredProblem.type === 'grouped_problem'
    ? unsupportedRowIdsForAi(answeredProblem, deterministicGeometryPayload, retryRowIds)
    : retryRowIds;

  if (allTargetRowsHaveDeterministicGrades && deterministicGeometryPayload) {
    return applyGroupedEvaluation(answeredProblem, deterministicGeometryPayload);
  }

  const gradingContext = buildGroupedGradingContext(answeredProblem, aiRowIds);
  const gradingPrompt = await loadGroupedProblemGradingPrompt();

  try {
    const { data, error } = await withTimeout(
      supabase.functions.invoke('ai-chat', {
        body: {
          message: `Grade this grouped problem. Return only the required JSON.\n\n${JSON.stringify(gradingContext)}`,
          modelId: input.selectedModelId,
          isUnified: true,
          language: input.language,
          customPrompt: gradingPrompt,
          problemContext: gradingContext,
          maxTokens: 3000,
        },
      }),
      GROUPED_GRADING_TIMEOUT_MS
    );

    if (error || !data) {
      return groupedGradingError(
        answeredProblem,
        input.language === 'fr'
          ? 'La correction prend trop de temps ou a échoué. Tes réponses sont conservées, tu peux réessayer.'
          : 'Grading took too long or failed. Your answers are saved, and you can try again.'
      );
    }
    const parsed = extractJsonObject(data.problemEvaluation || data.content || data);
    return applyValidGroupedEvaluation(answeredProblem, parsed, input.language);
  } catch (error) {
    console.warn('[problemSubmissionService] Grouped grading AI failed:', error);
    return groupedGradingError(
      answeredProblem,
      input.language === 'fr'
        ? 'La correction prend trop de temps. Tes réponses sont conservées, tu peux réessayer.'
        : 'Grading is taking too long. Your answers are saved, and you can try again.'
    );
  }
}

export async function generateGroupedRetryPractice(input: {
  problem: ProblemSubmission;
  rowId?: string;
  selectedModelId: string;
  language: string;
  schoolLevel?: string;
  country?: string;
  curriculum?: string;
  learningStyle?: string;
}): Promise<GroupedRetryPractice> {
  const finishLearnerJob = beginLearnerJob();
  try {

  const responseLanguage = input.language === 'fr' ? 'French' : 'English';
  const context = buildGroupedRetryPracticeContext(input.problem, input.rowId, {
    responseLanguage,
    schoolLevel: input.schoolLevel,
    country: input.country,
    curriculum: input.curriculum,
    learningStyle: input.learningStyle,
  });
  if (context.selectedRows.length === 0) {
    throw new Error('No evaluated selected rows are available for retry practice.');
  }
  const selectedPrompt = context.selectedRows[0]?.prompt || '';
  const arithmeticSourcePrompt = deriveGroupedRetryArithmeticSource(input.problem, selectedPrompt);
  const cacheHash = buildGroupedRetryPracticeHash(arithmeticSourcePrompt, responseLanguage);
  const reuseMeta = buildGroupedRetryPracticeReuseMeta(arithmeticSourcePrompt, responseLanguage, input.schoolLevel);
  const reusableExample = buildReusableExampleMetadata({
    sourcePrompt: arithmeticSourcePrompt,
    language: input.language,
    schoolLevel: input.schoolLevel,
    country: input.country,
    curriculum: input.curriculum,
    difficultyBand: reuseMeta.digitBand,
    teachingMethod: deriveReusableTeachingMethod(arithmeticSourcePrompt, context.wantsDiagram),
  });

  try {
    const { data: exactCached, error: exactCacheError } = await supabase
      .from('learner_explanations_cache')
      .select('id, explanation_data, usage_count, quality_score')
      .eq('exercise_hash', cacheHash)
      .gte('quality_score', 0)
      .order('quality_score', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (exactCacheError) {
      console.error('[problemSubmissionService] Grouped retry exact cache lookup failed:', exactCacheError);
    } else if (hasAdaptiveTeachingFlow(exactCached?.explanation_data)) {
      const cachedPractice = {
        ...(exactCached.explanation_data as unknown as GroupedRetryPractice),
        cacheEntryId: exactCached.id,
      };
      cachedPractice.similarProblem = normalizeGroupedRetryPracticeExample(
        arithmeticSourcePrompt,
        cachedPractice.similarProblem,
      );
      const cachedSource = (exactCached.explanation_data as unknown as GroupedRetryPractice).similarProblem;
      const cachedExampleSignature = buildReusableExampleMetadata({
        sourcePrompt: cachedPractice.similarProblem,
        language: input.language,
        schoolLevel: input.schoolLevel,
        country: input.country,
        curriculum: input.curriculum,
        difficultyBand: reuseMeta.digitBand,
      }).sourceSignature;
      const cachedValidation = validateReusableArtifact(cachedPractice, reusableExample);
      if (cachedPractice.similarProblem === cachedSource && cachedExampleSignature !== reusableExample.sourceSignature && cachedValidation.valid) {
        void supabase
          .from('learner_explanations_cache')
          .update({ usage_count: (exactCached.usage_count ?? 0) + 1 })
          .eq('id', exactCached.id);
        return cachedPractice;
      }
      console.warn('[problemSubmissionService] Ignoring incompatible exact explanation cache entry.');
    }
  } catch (exactCacheLookupError) {
    console.error('[problemSubmissionService] Unexpected grouped retry exact cache error:', exactCacheLookupError);
  }

  // Never reuse a worked explanation from a different exercise. Its frames,
  // highlights and check are tied to the example values and can contradict a
  // normalized similarProblem (for example displaying 33 × 5 while teaching 33 × 4).

  const customPrompt = await loadGroupedRetryPracticePrompt();

  const { data, error } = await withTimeout(
    supabase.functions.invoke('ai-chat', {
      body: {
        message: `Create an Explication for this grouped row. Return only the required JSON.\n\n${JSON.stringify(context)}`,
        modelId: input.selectedModelId,
        isUnified: true,
        language: input.language,
        customPrompt,
        problemContext: context,
        requestMode: 'groupedRetryPractice',
        reusableExample,
        maxTokens: 1800,
      },
    }),
    GROUPED_RETRY_PRACTICE_TIMEOUT_MS
  );

  if (error || !data || data.reusableExampleUnavailable) {
    // The shared library is an additive rollout dependency. Preserve the
    // existing Tutor experience with a deterministic, validated example and
    // never fall through to a paid provider when the library is unavailable.
    const fallback = buildDeterministicRetryFallback(arithmeticSourcePrompt, input.language);
    const fallbackValidation = validateReusableArtifact(fallback, reusableExample);
    if (!fallbackValidation.valid || !fallbackValidation.sanitized) throw new Error(input.language === 'fr' ? 'Impossible de préparer un exemple pédagogique sûr.' : 'Unable to prepare a safe teaching example.');
    return fallbackValidation.sanitized;
  }

  const parsed = parseGroupedRetryPractice(
    extractJsonObject(data.retryPractice || data.content || data)
  );
  if (!parsed || !hasAdaptiveTeachingFlow(parsed)) {
    throw new Error('The practice service did not return the required adaptive teaching steps.');
  }

  const validation = validateReusableArtifact(parsed, reusableExample);
  if (!validation.valid) {
    const fallback = buildDeterministicRetryFallback(arithmeticSourcePrompt, input.language);
    const fallbackValidation = validateReusableArtifact(fallback, reusableExample);
    if (!fallbackValidation.valid || !fallbackValidation.sanitized) throw new Error(input.language === 'fr' ? 'Impossible de préparer un exemple pédagogique sûr.' : 'Unable to prepare a safe teaching example.');
    return fallbackValidation.sanitized;
  }

  const normalizedSimilarProblem = normalizeGroupedRetryPracticeExample(
    arithmeticSourcePrompt,
    parsed.similarProblem,
  );
  if (normalizedSimilarProblem !== parsed.similarProblem) {
    throw new Error('The generated example did not preserve the original operation type. Please try again.');
  }

  try {
    const { data: cacheEntry } = await supabase
      .from('learner_explanations_cache')
      .upsert([{
        exercise_content: selectedPrompt,
        exercise_hash: cacheHash,
        subject_id: GROUPED_RETRY_PRACTICE_SUBJECT_ID,
        explanation_data: {
          ...parsed,
          groupedRetryPracticeVersion: GROUPED_RETRY_PRACTICE_CACHE_VERSION,
          reuseMeta,
        } as any,
        quality_score: 0,
        usage_count: 1,
      }], { onConflict: 'learner_user_id,exercise_hash' })
      .select('id')
      .single();

    if (cacheEntry?.id) {
      parsed.cacheEntryId = cacheEntry.id;
    }
  } catch (cacheSaveError) {
    console.error('[problemSubmissionService] Failed to save grouped retry cache:', cacheSaveError);
  }

  return parsed;

  } finally { finishLearnerJob(); }
}

export const __problemSubmissionServiceTest = {
  applyValidGroupedEvaluation,
  buildDeterministicGeometryEvaluationPayload,
  buildDerivedGeometryContext,
  buildGroupedGradingContext,
  buildGroupedRetryPracticeContext,
  buildDeterministicRetryFallback,
  deterministicGeometryEvaluationForRow,
  enforceDeterministicSelectedAssertionTruth,
  expectedGeometryValueForRow,
  extractJsonObject,
  defaultGroupedRetryPracticePrompt: DEFAULT_GROUPED_RETRY_PRACTICE_PROMPT,
  groupedProblemExtractionPrompt: DEFAULT_GROUPED_PROBLEM_EXTRACTION_PROMPT,
  groupedProblemExtractionUsageType: GROUPED_PROBLEM_EXTRACTION_USAGE_TYPE,
  groupedProblemGradingPrompt: DEFAULT_GROUPED_PROBLEM_GRADING_PROMPT,
  groupedProblemGradingUsageType: GROUPED_PROBLEM_GRADING_USAGE_TYPE,
  groupedRetryPracticePrompt: DEFAULT_GROUPED_RETRY_PRACTICE_PROMPT,
  groupedRetryPracticeUsageType: GROUPED_RETRY_PRACTICE_USAGE_TYPE,
  groupedGradingError,
  hasValidGroupedEvaluation,
  hasValidGroupedRetryPractice,
  loadGroupedProblemExtractionPrompt,
  loadGroupedProblemGradingPrompt,
  loadGroupedRetryPracticePrompt,
  mergeExtractedProblem,
  normalizeNoEvidenceNeededMultipartEvaluations,
  parseGroupedRetryPractice,
  buildGroupedRetryPracticeHash,
};
