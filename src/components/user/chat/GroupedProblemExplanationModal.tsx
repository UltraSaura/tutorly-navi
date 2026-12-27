import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Loader2, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { GroupedRetryPractice, ProblemSubmission } from '@/types/chat';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useLanguage } from '@/context/SimpleLanguageContext';
import { InteractiveStudentSession } from '@/features/explanations/InteractiveStudentSession';
import { useLearner } from '@/context/FamilyProfileContext';
import { useUserCurriculumProfile } from '@/hooks/useUserCurriculumProfile';
import { buildUnifiedStudentContext, getUnifiedTutorRendererFallbackReasons, hasMinimumUnifiedRendererContext, isUnifiedTutorExplainEnabled, resolveUnifiedSimilarExample, selectUniqueTutorSkillMatch, UNIFIED_TUTOR_EXPLAIN_FLAG } from '@/features/explanations/unifiedTutorRouting';
import { useUserContext } from '@/hooks/useUserContext';
import { useActiveSchoolLevel } from '@/hooks/useActiveSchoolLevel';
import { isUnder11YearsOld } from '@/utils/gradeLevelMapping';

const UnifiedExplainSession = React.lazy(() => import('@/pages/dev/UnifiedExplainPrototypePage').then(module => ({ default: module.UnifiedExplainSession })));
import { GeometryDiagram } from './GeometryDiagram';
import { toChildFriendlyExplanationText } from '@/features/explanations/childFriendlyText';
import { trackLearningInteraction } from '@/services/learningAnalytics';
import { HomeworkSmartLearningResourcesCard } from '@/components/learning/HomeworkSmartLearningResourcesCard';
import type { SafeHomeworkLearningRow } from '@/services/homeworkLearningResources';
import { useHomeworkLearningResources } from '@/hooks/useHomeworkLearningResources';
import { supabase } from '@/integrations/supabase/client';
import { resolveArithmeticCurriculumMatchForHomework } from '@/services/smartLearningResources';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';
import { resolveTutorArithmeticLaunch } from '@/features/explanations/tutorExplanationLaunch';

interface GroupedProblemExplanationModalProps {
  problem: ProblemSubmission | null;
  practice: GroupedRetryPractice | null;
  loading: boolean;
  error: string | null;
  rowId?: string;
  onClose: () => void;
  onRetry?: () => void;
  homeworkLearningRows?: SafeHomeworkLearningRow[];
  onLike?: () => void;
  onDislike?: () => void;
  feedback?: 'like' | 'dislike' | null;
  feedbackLoading?: boolean;
}

const selectedEvaluatedRows = (problem: ProblemSubmission, rowId?: string) =>
  problem.sections.flatMap(section => section.rows.filter(row =>
    row.selected && row.evaluation && (!rowId || row.id === rowId)
  ));

const normalizeSubjectText = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const flattenTextValues = (values: unknown[]): string => {
  const out: string[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value == null) return;
    out.push(String(value));
  };
  values.forEach(visit);
  return out.join(' ');
};

const hasMathEvidence = (values: unknown[]): boolean => {
  const text = normalizeSubjectText(flattenTextValues(values));
  const hasArithmeticExpression = /\d+(?:[,.]\d+)?\s*(?:[+\-×÷*/=]| x )\s*\d+(?:[,.]\d+)?/.test(text);
  const hasFraction = /\\frac|\b\d+\s*\/\s*\d+\b/.test(text);
  const hasMathKeyword = [
    'mathematiques', 'mathematics', 'maths', 'math', 'calcul', 'nombre',
    'operation', 'addition', 'soustraction', 'multiplication', 'division',
    'fraction', 'decimal', 'decimaux', 'geometrie', 'perimetre', 'aire',
    'proportionnalite', 'probabilite',
  ].some((keyword) => text.includes(keyword));

  return hasArithmeticExpression || hasFraction || hasMathKeyword;
};

const inferBroadSubjectSlug = (values: unknown[]): string => {
  const text = normalizeSubjectText(flattenTextValues(values));

  if (hasMathEvidence(values)) return 'mathematiques';

  const subjectChecks: Array<{ slug: string; keywords: string[] }> = [
    {
      slug: 'francais',
      keywords: [
        'francais', 'french', 'grammaire', 'conjugaison', 'orthographe',
        'lecture', 'vocabulaire', 'poesie', 'poeme', 'phrase', 'verbe',
        'sujet', 'adjectif', 'nom commun', 'dictée', 'dictee',
      ],
    },
    {
      slug: 'histoire',
      keywords: [
        'histoire', 'history', 'chronologie', 'siecle', 'revolution',
        'guerre', 'roi', 'empire', 'moyen age', 'antiquite',
        'prehistoire', 'napoleon', 'republique',
      ],
    },
    {
      slug: 'geographie',
      keywords: [
        'geographie', 'geography', 'carte', 'pays', 'ville', 'continent',
        'relief', 'climat', 'fleuve', 'ocean', 'mer', 'region',
        'capitale', 'territoire',
      ],
    },
    {
      slug: 'anglais',
      keywords: [
        'anglais', 'english', 'translate', 'traduire', 'vocabulary',
        'grammar', 'sentence', 'word', 'verb', 'adjective',
      ],
    },
    {
      slug: 'sciences',
      keywords: [
        'sciences', 'science', 'svt', 'physique', 'chimie', 'biologie',
        'energie', 'matiere', 'vivant', 'animal', 'plante', 'corps humain',
        'electricite', 'experience',
      ],
    },
    {
      slug: 'mathematiques',
      keywords: [
        'mathematiques', 'mathematics', 'maths', 'math', 'calcul',
        'nombre', 'operation', 'addition', 'soustraction', 'multiplication',
        'division', 'fraction', 'decimal', 'geometrie', 'angle', 'perimetre',
        'aire', 'proportionnalite', 'probabilite', '+', '-', '×', '÷', '=',
      ],
    },
  ];

  return subjectChecks.find(({ keywords }) =>
    keywords.some((keyword) => text.includes(keyword))
  )?.slug || 'mathematiques';
};

const subjectSlugToLearningSubject = (slug: string) => {
  switch (slug) {
    case 'francais':
      return 'french';
    case 'histoire':
      return 'history';
    case 'geographie':
      return 'geography';
    case 'anglais':
      return 'english';
    case 'sciences':
      return 'science';
    case 'mathematiques':
    default:
      return 'math';
  }
};

const GroupedProblemExplanationModal = ({
  problem,
  practice,
  loading,
  error,
  rowId,
  onClose,
  onRetry,
  homeworkLearningRows = [],
  onLike,
  onDislike,
  feedback = null,
  feedbackLoading = false,
}: GroupedProblemExplanationModalProps) => {
  const ui = useInterfaceTranslation();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const { userContext } = useUserContext();
  const { learnerId } = useLearner();
  const { profile } = useUserCurriculumProfile();
  const { activeLevel, source: gradeSource } = useActiveSchoolLevel();
  const trackedOpenKeyRef = React.useRef<string | null>(null);
  const trackedSupportKeyRef = React.useRef<string | null>(null);

  const fallbackRows = problem ? selectedEvaluatedRows(problem, rowId) : [];
  const attemptedRow = fallbackRows.length === 1 && fallbackRows[0].evaluation?.isCorrect === false ? fallbackRows[0] : undefined;
  const originalHomeworkAttempt = attemptedRow ? { question: attemptedRow.prompt, answer: attemptedRow.evaluation?.selectedAnswer ?? attemptedRow.studentAnswer ?? attemptedRow.selectedOption ?? '' } : undefined;
  const originalExercise = [problem?.statement, problem?.instructions, problem?.extractedText, problem?.rawText, fallbackRows.map(row => row.prompt).join(' ')].filter(Boolean).join('\n');
  const grade = gradeSource === 'student_profile' ? activeLevel || profile?.levelCode : profile?.levelCode;
  const standaloneLaunch = resolveTutorArithmeticLaunch({
    homeworkExpression: originalExercise,
    learnerId,
    countryCode: profile?.countryCode,
    grade,
    language,
    subject: 'math',
    hostname: typeof window === 'undefined' ? '' : window.location.hostname,
    isDev: import.meta.env.DEV,
  });
  const standaloneUnifiedRoute = Boolean(!practice && problem && standaloneLaunch.eligible);
  const isKidMode = Boolean(activeLevel && isUnder11YearsOld(activeLevel));
  const resourceRows = React.useMemo<SafeHomeworkLearningRow[]>(() => {
    if (homeworkLearningRows.length > 0) return homeworkLearningRows;
    if (!practice) return [];

    return [{
      prompt: practice.similarProblem,
      detectedConcept: practice.concept,
      gradingExplanation: practice.method,
    }];
  }, [homeworkLearningRows, practice]);
  const directSubjectEvidence = React.useMemo(() => [
    problem?.title,
    problem?.statement,
    problem?.instructions,
    problem?.sharedContext,
    problem?.rawText,
    problem?.extractedText,
    practice?.concept,
    practice?.similarProblem,
    practice?.method,
    practice?.retryPrompt,
    resourceRows.map(row => [
      row.label,
      row.prompt,
      row.rowKind,
      row.detectedConcept,
      row.gradingExplanation,
    ]),
  ], [practice, problem, resourceRows]);
  const detectedSubjectSlug = React.useMemo(
    () => inferBroadSubjectSlug(directSubjectEvidence),
    [directSubjectEvidence]
  );
  const hasDirectMathEvidence = React.useMemo(
    () => hasMathEvidence(directSubjectEvidence),
    [directSubjectEvidence]
  );
  const learningResourcesInput = React.useMemo(() => {
    if (!problem || resourceRows.length === 0 || standaloneUnifiedRoute) return null;

    return {
      rows: resourceRows,
      sourceId: problem.submissionId || problem.id,
      title: problem.title,
      subject: subjectSlugToLearningSubject(detectedSubjectSlug),
      gradeLevel: gradeSource === 'student_profile' ? activeLevel || profile?.levelCode : profile?.levelCode,
      country: profile?.countryCode,
      curriculum: undefined,
      responseLanguage: language,
      limit: 4,
    };
  }, [
    activeLevel,
    detectedSubjectSlug,
    language,
    problem,
    resourceRows,
    standaloneUnifiedRoute,
    gradeSource,
    profile?.countryCode,
    profile?.levelCode,
  ]);
  const { data: learningResources, isLoading: learningResourcesLoading } = useHomeworkLearningResources(learningResourcesInput);
  const originalExpression = extractExpressionFromText(originalExercise) || '';
  const standaloneCurriculumQuery = useQuery({
    queryKey: ['unified-tutor-grouped-arithmetic-curriculum', learnerId, profile?.countryCode, grade, originalExpression],
    enabled: Boolean(problem && standaloneUnifiedRoute && learnerId && profile?.countryCode && grade && originalExpression),
    staleTime: 10 * 60 * 1000,
    retry: false,
    queryFn: () => resolveArithmeticCurriculumMatchForHomework({
      source: 'homework', subject: 'math', gradeLevel: grade, country: profile?.countryCode,
      text: `Prompt: ${originalExpression}`, responseLanguage: language,
      sourceId: problem?.submissionId || problem?.id,
    }),
  });
  const targetedQuiz = React.useMemo(
    () => learningResources?.recommendations.find((recommendation) => recommendation.type === 'quiz') || null,
    [learningResources?.recommendations]
  );
  const targetedVideo = React.useMemo(
    () => learningResources?.recommendations.find((recommendation) => recommendation.type === 'video') || null,
    [learningResources?.recommendations]
  );
  const unifiedExpression = standaloneLaunch.similarExpression || resolveUnifiedSimilarExample(originalExercise, practice?.similarProblem || '');
  const curriculumMatches = standaloneUnifiedRoute ? standaloneCurriculumQuery.data : learningResources?.skillMatches;
  const primarySkillMatch = curriculumMatches?.[0] || null;
  const verifiedTutorSkillMatch = selectUniqueTutorSkillMatch(curriculumMatches, {
    countryCode: profile?.countryCode,
    grade,
    subject: unifiedExpression ? 'math' : subjectSlugToLearningSubject(detectedSubjectSlug),
    expression: originalExpression,
  });
  const unifiedStudentContext = buildUnifiedStudentContext({
    learnerId,
    countryCode: profile?.countryCode,
    grade,
    language,
    curriculum: verifiedTutorSkillMatch?.curriculum,
    curriculumVersion: verifiedTutorSkillMatch?.curriculumVersion,
    objectiveId: verifiedTutorSkillMatch?.objectiveId,
    objective: verifiedTutorSkillMatch?.objectiveText,
    learningObjective: verifiedTutorSkillMatch?.objectiveText,
    topicId: verifiedTutorSkillMatch?.topicId,
    subject: unifiedExpression ? 'math' : detectedSubjectSlug || undefined,
  });
  const unifiedRouteReasons = getUnifiedTutorRendererFallbackReasons({
    flagEnabled: UNIFIED_TUTOR_EXPLAIN_FLAG,
    hostname: typeof window === 'undefined' ? '' : window.location.hostname,
    isDev: import.meta.env.DEV,
    language,
    safeExampleAvailable: Boolean(unifiedExpression),
    learnerId,
    countryCode: profile?.countryCode,
    grade,
    subject: unifiedExpression ? 'math' : detectedSubjectSlug,
  });
  const useUnifiedTutor = unifiedRouteReasons.length === 0
    && isUnifiedTutorExplainEnabled()
    && Boolean(unifiedExpression && hasMinimumUnifiedRendererContext(unifiedStudentContext));
  const curriculumResolutionStatus = verifiedTutorSkillMatch ? 'resolved'
    : standaloneUnifiedRoute
      ? standaloneCurriculumQuery.isLoading ? 'checking' : standaloneCurriculumQuery.isError ? 'unavailable' : 'unresolved'
      : learningResourcesInput ? learningResourcesLoading ? 'checking' : learningResources?.skillMatches.length ? 'unresolved' : 'unavailable'
        : 'not_attempted';
  const artifactEligible = Boolean(verifiedTutorSkillMatch?.topicId && verifiedTutorSkillMatch.objectiveId);
  const evidenceEligible = artifactEligible;
  const renderInteractiveExplanation = () => {
    if ((standaloneUnifiedRoute && standaloneCurriculumQuery.isLoading) || (practice && learningResourcesLoading)) {
      return <div className="p-4 text-sm" role="status" data-testid="unified-tutor-routing-pending">{language === 'fr' ? 'Préparation de l’explication…' : 'Preparing the explanation…'}</div>;
    }
    if (useUnifiedTutor && unifiedExpression && unifiedStudentContext) {
      return <React.Suspense fallback={<div className="p-4 text-sm" role="status">{language === 'fr' ? 'Préparation de l’explication…' : 'Preparing the explanation…'}</div>}>
        <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="unified" data-selected-renderer="unified" data-renderer-eligibility="eligible" data-curriculum-resolution={curriculumResolutionStatus} data-artifact-eligibility={artifactEligible ? 'eligible' : 'not-eligible'} data-evidence-eligibility={evidenceEligible ? 'eligible' : 'not-eligible'} data-content-source="pending" data-fallback-reasons="">
          <UnifiedExplainSession
            key={`${learnerId}:${problem?.submissionId || problem?.id}:${rowId || 'all'}`}
            initialExpression={unifiedExpression}
            studentContext={unifiedStudentContext}
            originalHomeworkText={originalExercise}
            originalHomeworkAttempt={originalHomeworkAttempt}
            onRetryOriginal={onRetry}
            onClose={onClose}
          />
        </div>
      </React.Suspense>;
    }
    return <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="legacy" data-selected-renderer="legacy" data-renderer-eligibility="ineligible" data-curriculum-resolution={curriculumResolutionStatus} data-artifact-eligibility="not-eligible" data-evidence-eligibility="not-eligible" data-fallback-reasons={unifiedRouteReasons.join(',')}>
      {practice
        ? <InteractiveStudentSession practice={practice} language={language === 'fr' ? 'fr' : 'en'} onRetryOriginal={onRetry} />
        : <div className="rounded-lg border bg-muted/40 p-4 text-sm" role="status">{language === 'fr' ? 'Aucune explication sûre n’est disponible pour cet exercice.' : 'No safe explanation is available for this exercise.'}{onRetry && <Button className="mt-3" onClick={onRetry}>{language === 'fr' ? 'Retourner à l’exercice' : 'Return to the exercise'}</Button>}</div>}
    </div>;
  };
  const matchedTopicId = targetedQuiz?.sourceId || targetedVideo?.sourceId || primarySkillMatch?.topicId || null;
  const { data: matchedTopicRoute } = useQuery({
    queryKey: ['homework-explanation-topic-route', matchedTopicId],
    queryFn: async (): Promise<{ subjectSlug: string; topicSlug: string } | null> => {
      if (!matchedTopicId) return null;

      // The generated Supabase relationship type omits this valid nested PostgREST select.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any)
        .from('topics')
        .select('slug, category:learning_categories!inner(subject:subjects!inner(slug))')
        .eq('id', matchedTopicId)
        .maybeSingle();

      const category = Array.isArray(data?.category) ? data.category[0] : data?.category;
      const subject = Array.isArray(category?.subject) ? category.subject[0] : category?.subject;

      if (!data?.slug || !subject?.slug) return null;
      return {
        subjectSlug: subject.slug,
        topicSlug: data.slug,
      };
    },
    enabled: Boolean(matchedTopicId),
    staleTime: 10 * 60 * 1000,
  });
  const matchedTopicRouteForDetectedSubject = React.useMemo(() => {
    if (!matchedTopicRoute) return null;
    if (hasDirectMathEvidence && matchedTopicRoute.subjectSlug !== 'mathematiques') return null;
    return matchedTopicRoute;
  }, [hasDirectMathEvidence, matchedTopicRoute]);
  const fallbackSubjectSlug = React.useMemo(() => inferBroadSubjectSlug([
    detectedSubjectSlug,
    directSubjectEvidence,
    primarySkillMatch?.subject,
    primarySkillMatch?.domain,
    primarySkillMatch?.subdomain,
    primarySkillMatch?.topic,
    primarySkillMatch?.studentFriendlyLabel,
    primarySkillMatch?.keywords,
    targetedQuiz?.title,
    targetedQuiz?.description,
    targetedQuiz?.keywords,
    targetedVideo?.title,
    targetedVideo?.description,
    targetedVideo?.keywords,
    problem?.title,
    problem?.statement,
    problem?.instructions,
    problem?.sharedContext,
    problem?.rawText,
    problem?.extractedText,
    practice?.concept,
    practice?.similarProblem,
    practice?.method,
    practice?.retryPrompt,
    resourceRows.map(row => [
      row.label,
      row.prompt,
      row.rowKind,
      row.detectedConcept,
      row.gradingExplanation,
    ]),
  ]), [
    detectedSubjectSlug,
    directSubjectEvidence,
    practice,
    primarySkillMatch,
    problem,
    resourceRows,
    targetedQuiz,
    targetedVideo,
  ]);
  const targetedLessonRoute = React.useMemo(() => {
    if (targetedVideo && matchedTopicRouteForDetectedSubject) {
      return `/learning/video/${encodeURIComponent(targetedVideo.id)}`;
    }

    if (matchedTopicRouteForDetectedSubject) {
      return `/learning/${encodeURIComponent(matchedTopicRouteForDetectedSubject.subjectSlug)}/${encodeURIComponent(matchedTopicRouteForDetectedSubject.topicSlug)}`;
    }

    return `/learning/${encodeURIComponent(fallbackSubjectSlug)}`;
  }, [fallbackSubjectSlug, matchedTopicRouteForDetectedSubject, targetedVideo]);

  const handleTargetedLesson = React.useCallback(() => {
    onClose();
    navigate(targetedLessonRoute);
  }, [navigate, onClose, targetedLessonRoute]);

  React.useEffect(() => {
    if (!problem) return;
    document.body.classList.add('explanation-modal-open');
    document.documentElement.classList.add('explanation-modal-open');
    return () => {
      document.body.classList.remove('explanation-modal-open');
      document.documentElement.classList.remove('explanation-modal-open');
    };
  }, [problem]);

  React.useEffect(() => {
    if (!problem || !practice) return;
    const key = `${problem.submissionId || problem.id}:${rowId || 'selected'}`;
    if (trackedOpenKeyRef.current === key) return;
    trackedOpenKeyRef.current = key;

    trackLearningInteraction({
      eventType: 'grouped_retry_opened',
      learningStyleUsed: userContext?.learning_style,
      supportType: practice.learningStyleSupport?.style || userContext?.learning_style,
      subject: 'Math',
      concept: practice.concept,
      metadata: {
        problemType: problem.type,
        hasLearningStyleSupport: Boolean(practice.learningStyleSupport),
      },
    });
  }, [practice, problem, rowId, userContext?.learning_style]);

  React.useEffect(() => {
    if (!problem || !practice?.learningStyleSupport) return;
    const key = `${problem.submissionId || problem.id}:${rowId || 'selected'}:${practice.learningStyleSupport.title}`;
    if (trackedSupportKeyRef.current === key) return;
    trackedSupportKeyRef.current = key;

    trackLearningInteraction({
      eventType: 'grouped_learning_style_support_viewed',
      learningStyleUsed: practice.learningStyleSupport.style,
      supportType: practice.learningStyleSupport.style,
      subject: 'Math',
      concept: practice.concept,
      metadata: {
        supportTitle: practice.learningStyleSupport.title,
        problemType: problem.type,
      },
    });
  }, [practice?.learningStyleSupport, practice?.concept, problem, rowId]);

  if (!problem) return null;

  return (
    <div className={useUnifiedTutor && unifiedExpression ? "fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 p-0 md:items-center md:p-4" : "fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"}>
      <div className={useUnifiedTutor && unifiedExpression ? "flex h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none border-0 bg-card shadow-lg md:h-[min(90dvh,820px)] md:max-w-5xl md:rounded-2xl md:border" : "flex h-[88dvh] max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg"}>
        {!(useUnifiedTutor && unifiedExpression) && <div className="flex items-center justify-between border-b border-border px-4 py-4">
          <h3 className="font-semibold text-base text-foreground sm:text-lg">
            {language === 'fr' ? 'Explication' : ui("Explanation")}
          </h3>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8" aria-label={ui("Close")}>
            <X size={16} />
          </Button>
        </div>}

        <div className={useUnifiedTutor && unifiedExpression ? "min-h-0 flex-1 overflow-hidden" : "min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4"}>
          {loading && (
            <div className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              {language === 'fr'
                ? 'Préparation de l’explication avec un exemple différent...'
                : 'Preparing an explanation with a different example...'}
            </div>
          )}

          {!loading && useUnifiedTutor && unifiedExpression && unifiedStudentContext && (
            renderInteractiveExplanation()
          )}

          {!loading && !useUnifiedTutor && practice && (
            <>
              {isKidMode ? (
                  <div className="space-y-3">
                    <section className="rounded-lg border border-amber-100 bg-amber-50 p-4">
                      <h4 className="mb-2 text-sm font-semibold text-amber-950">
                        {language === 'fr' ? "L'idée à comprendre" : 'The idea to understand'}
                      </h4>
                      <p className="text-sm leading-6 text-amber-950">
                        {toChildFriendlyExplanationText(practice.concept)}
                      </p>
                    </section>

                    <section className="rounded-lg border bg-muted/40 p-4">
                      <h4 className="text-sm font-semibold text-foreground mb-2">
                        {language === 'fr' ? 'Exemple guidé' : 'Guided example'}
                      </h4>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                        {toChildFriendlyExplanationText(practice.similarProblem)}
                      </p>
                    </section>

                    <section className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                      <h4 className="text-sm font-semibold text-blue-950 mb-3">
                        {language === 'fr' ? 'Entraînement interactif' : 'Interactive practice'}
                      </h4>
                      {practice.diagram && (
                        <div className="mb-3">
                          <GeometryDiagram diagram={practice.diagram} />
                        </div>
                      )}
                      {renderInteractiveExplanation()}
                    </section>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Button type="button" variant="ghost" onClick={handleTargetedLesson}>
                        {language === 'fr' ? 'Besoin de plus d’aide ? Voir la leçon complète' : 'Need more help? View the full lesson'}
                      </Button>
                      {!practice.animationSteps?.length && (
                        <Button type="button" className="rounded-xl px-5" onClick={onRetry}>
                          {language === 'fr' ? 'Réessayer mon exercice' : 'Retry my exercise'}
                        </Button>
                      )}
                    </div>
                  </div>
              ) : (
                <>
                  <section className="rounded-lg border bg-muted/40 p-4">
                    <h4 className="text-sm font-semibold text-foreground mb-2">
                      {language === 'fr' ? 'Idée à travailler' : 'Concept to practice'}
                    </h4>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {practice.concept}
                    </p>
                  </section>

                  {practice.learningStyleSupport && (
                    <section className="rounded-lg border border-indigo-200 bg-indigo-50 p-4">
                      <h4 className="text-sm font-semibold text-indigo-950 mb-2">
                        {practice.learningStyleSupport.title}
                      </h4>
                      {practice.diagram && (
                        <div className="mb-3">
                          <GeometryDiagram diagram={practice.diagram} />
                        </div>
                      )}
                      <p className="text-sm text-indigo-950 whitespace-pre-wrap">
                        {practice.learningStyleSupport.content}
                      </p>
                      <div className="mt-4">
                        {renderInteractiveExplanation()}
                      </div>
                    </section>
                  )}

                  {!practice.learningStyleSupport && (
                    <section className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                      <h4 className="text-sm font-semibold text-blue-950 mb-2">
                        {language === 'fr' ? 'Exemple similaire' : 'Similar problem'}
                      </h4>
                      {practice.diagram && (
                        <div className="mb-3">
                          <GeometryDiagram diagram={practice.diagram} />
                        </div>
                      )}
                      <p className="text-sm text-blue-950 whitespace-pre-wrap">
                        {practice.similarProblem}
                      </p>
                      <div className="mt-4">
                        {renderInteractiveExplanation()}
                      </div>
                    </section>
                  )}

                  <section className="rounded-lg border border-green-200 bg-green-50 p-4">
                    <h4 className="text-sm font-semibold text-green-950 mb-2">
                      {language === 'fr' ? ui("Auto-vérification") : 'Self-check'}
                    </h4>
                    <p className="text-sm text-green-950 whitespace-pre-wrap">
                      {practice.retryPrompt}
                    </p>
                  </section>

                  <section className="rounded-lg border bg-card p-4">
                    <h4 className="text-sm font-semibold text-foreground mb-2">
                      {language === 'fr' ? 'Méthode' : ui("Method")}
                    </h4>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {practice.method}
                    </p>
                  </section>

                  {practice.commonMistake && (
                    <section className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                      <h4 className="text-sm font-semibold text-amber-950 mb-2">
                        {language === 'fr' ? 'Attention' : 'Watch out'}
                      </h4>
                      <p className="text-sm text-amber-950 whitespace-pre-wrap">
                        {practice.commonMistake}
                      </p>
                    </section>
                  )}

                  {practice.parentHelpHint && (
                    <section className="rounded-lg border bg-muted/40 p-4">
                      <h4 className="text-sm font-semibold text-foreground mb-2">
                        {language === 'fr' ? 'Conseil pour les parents' : 'Parent help hint'}
                      </h4>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                        {practice.parentHelpHint}
                      </p>
                    </section>
                  )}
                </>
              )}

              {!isKidMode && (onLike || onDislike) && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant={feedback === 'like' ? 'default' : 'outline'}
                    size="sm"
                    disabled={feedbackLoading}
                    onClick={onLike}
                  >
                    <ThumbsUp className="mr-2 h-4 w-4" />
                    {language === 'fr' ? 'J’aime' : 'Like'}
                  </Button>
                  <Button
                    type="button"
                    variant={feedback === 'dislike' ? 'destructive' : 'outline'}
                    size="sm"
                    disabled={feedbackLoading}
                    onClick={onDislike}
                  >
                    <ThumbsDown className="mr-2 h-4 w-4" />
                    {language === 'fr' ? 'Je n’aime pas' : 'Dislike'}
                  </Button>
                </div>
              )}

              {!isKidMode && homeworkLearningRows.length > 0 && (
                <HomeworkSmartLearningResourcesCard
                  rows={homeworkLearningRows}
                  sourceId={problem.submissionId || problem.id}
                  title={problem.title}
                  onPracticeClick={onRetry}
                />
              )}
            </>
          )}

          {!loading && error && (
            <>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium">
                    {language === 'fr'
                      ? 'L’explication n’a pas pu être générée.'
                      : 'The explanation could not be generated.'}
                  </p>
                  <p className="mt-1">{error}</p>
                </div>
              </div>

              {onRetry && (
                <Button type="button" onClick={onRetry} className="w-full">
                  {language === 'fr' ? 'Réessayer de générer l’explication' : 'Try generating the explanation again'}
                </Button>
              )}

              {fallbackRows.length > 0 && (
                <section className="rounded-lg border bg-muted/40 p-4 space-y-3">
                  <h4 className="text-sm font-semibold text-foreground">
                    {language === 'fr' ? 'Correction déjà disponible' : 'Available correction'}
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    {language === 'fr'
                      ? 'La correction exacte reste visible sur la carte. Cet encadré est seulement un secours si l’explication échoue.'
                      : 'The exact correction remains visible on the card. This section is only a fallback if the explanation fails.'}
                  </p>
                  {fallbackRows.map(row => (
                    <div key={row.id} className="rounded-md border bg-card p-3 text-sm space-y-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{row.label}</Badge>
                        <span className="font-medium">
                          {language === 'fr' ? 'Affirmation sélectionnée' : 'Selected assertion'}
                        </span>
                      </div>
                      {row.evaluation?.feedback && (
                        <p className="text-muted-foreground whitespace-pre-wrap">{row.evaluation.feedback}</p>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {homeworkLearningRows.length > 0 && (
                <HomeworkSmartLearningResourcesCard
                  rows={homeworkLearningRows}
                  sourceId={problem.submissionId || problem.id}
                  title={problem.title}
                  onPracticeClick={onRetry}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default GroupedProblemExplanationModal;
