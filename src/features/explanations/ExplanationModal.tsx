import { isSupportedDivision } from "./quickExplanation";
import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TwoCards } from './TwoCards';
import { useTwoCardTeaching, TeachingSections } from './useTwoCardTeaching';
import { useLanguage } from '@/context/SimpleLanguageContext';
import type { SafeHomeworkLearningRow } from '@/services/homeworkLearningResources';
import { QuizOverlay } from '@/components/learning/QuizOverlay';
import { useLearner } from '@/context/FamilyProfileContext';
import type { QuizBank } from '@/types/quiz-bank';
import { InteractiveStudentSession } from './InteractiveStudentSession';
import { teachingSectionsToInteractivePractice } from './teachingPracticeAdapter';
import { buildUnifiedStudentContext, getUnifiedTutorFallbackReasons, hasMinimumUnifiedStudentContext, isUnifiedTutorExplainEnabled, resolveUnifiedSimilarExample, resolveUniqueTopicObjectiveForExpression, UNIFIED_TUTOR_EXPLAIN_FLAG } from './unifiedTutorRouting';
import { useUserCurriculumProfile } from '@/hooks/useUserCurriculumProfile';
import { useActiveSchoolLevel } from '@/hooks/useActiveSchoolLevel';
import { useTopicObjectives } from '@/hooks/useTopicObjectives';
import { supabase } from '@/integrations/supabase/client';

const UnifiedExplainSession = React.lazy(() => import('@/pages/dev/UnifiedExplainPrototypePage').then(module => ({ default: module.UnifiedExplainSession })));

interface ExplanationModalProps {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  sections: TeachingSections | null;
  error: string | null;
  onTryAgain?: () => void;
  exerciseQuestion?: string;
  imageUrl?: string;
  topicId?: string;
  subjectSlug?: string;
  topicSlug?: string;
  homeworkLearningRows?: SafeHomeworkLearningRow[];
  homeworkSourceId?: string;
  homeworkTitle?: string;
  onLike?: () => void;
  onDislike?: () => void;
  feedback?: 'like' | 'dislike' | null;
  feedbackLoading?: boolean;
  onRetryOriginal?: () => void;
}

export function ExplanationModal({ 
  open, 
  onClose, 
  loading, 
  sections, 
  error,
  onTryAgain,
  exerciseQuestion,
  imageUrl,
  topicId,
  subjectSlug,
  topicSlug,
  homeworkLearningRows = [],
  homeworkSourceId,
  homeworkTitle,
  onLike,
  onDislike,
  feedback = null,
  feedbackLoading = false,
  onRetryOriginal,
}: ExplanationModalProps) {
  const { t, language } = useLanguage();
  const { user } = useLearner();
  const { profile } = useUserCurriculumProfile();
  const schoolLevel = useActiveSchoolLevel();
  const { data: topicObjectives, isLoading: topicObjectivesLoading } = useTopicObjectives(topicId);
  const { data: topicCurriculumContext, isLoading: topicContextLoading } = useQuery({
    queryKey: ['unified-tutor-topic-curriculum', topicId],
    enabled: Boolean(topicId),
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      if (!topicId) return null;
      // The generated Supabase relationship type omits this valid nested PostgREST select.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from('topics')
        .select('curriculum_country_code,curriculum_level_code,category:learning_categories!inner(subject:subjects!inner(slug))')
        .eq('id', topicId)
        .maybeSingle();
      if (error) throw error;
      const category = Array.isArray(data?.category) ? data.category[0] : data?.category;
      const subject = Array.isArray(category?.subject) ? category.subject[0] : category?.subject;
      return {
        countryCode: data?.curriculum_country_code ?? null,
        grade: data?.curriculum_level_code ?? null,
        subject: subject?.slug ?? null,
      };
    },
  });
  const [generatedPractice, setGeneratedPractice] = React.useState<QuizBank | null>(null);

  useEffect(() => {
    if (!open) return;

    document.body.classList.add('explanation-modal-open');

    return () => {
      document.body.classList.remove('explanation-modal-open');
    };
  }, [open]);
  
  // Debug logging
  console.log('[ExplanationModal] Props received:', {
    open,
    loading,
    sections: sections ? 'Present' : 'Null',
    sectionsType: typeof sections,
    sectionsContent: sections,
    error,
    exerciseQuestion: exerciseQuestion?.substring(0, 50) + '...'
  });
  
  if (!open) return null;

  const handleTryAgain = () => {
    if (onTryAgain) {
      onTryAgain();
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
      <div className="flex h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg md:h-[85vh]">
        <div className="flex shrink-0 items-center justify-between border-b border-border p-5">
          <h3 className="font-semibold text-lg text-foreground">
            {generatedPractice?.title || t("exercises.explanation.modal_title")}
          </h3>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => generatedPractice ? setGeneratedPractice(null) : onClose()}
            className="h-6 w-6"
            aria-label={t("form.aria.close")}
          >
            <X size={16} />
          </Button>
        </div>

        <div className={generatedPractice ? "min-h-0 flex-1 overflow-hidden" : "min-h-0 flex-1 overflow-y-auto p-5"}>
          {generatedPractice ? (
            <QuizOverlay
              bank={generatedPractice}
              userId={user?.id ?? 'local-practice'}
              onClose={() => setGeneratedPractice(null)}
              recordAttempt={false}
              embedded
            />
          ) : loading ? (
            <div className="space-y-4">
              <Skeleton className="h-20 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
            </div>
          ) : error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : sections ? (
            <div className="flex h-full min-h-0 flex-col">

              {imageUrl && (
                <div className="mb-6 shrink-0">
                  <img 
                    src={imageUrl} 
                    alt={t('exercises.explanation.image_alt')}
                    className="max-h-[60vh] w-auto mx-auto rounded-xl shadow-lg"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              )}
              {(() => {
                const interactivePractice = teachingSectionsToInteractivePractice(sections, language === 'fr' ? 'fr' : 'en');
                const originalExercise = exerciseQuestion || sections.exercise;
                const safeExpression = interactivePractice
                  ? resolveUnifiedSimilarExample(originalExercise, interactivePractice.similarProblem)
                  : null;
                const grade = schoolLevel.source === 'student_profile' ? schoolLevel.activeLevel : profile?.levelCode;
                const objectiveResolution = resolveUniqueTopicObjectiveForExpression(topicObjectives, {
                  topicId,
                  expectedTopicId: topicId,
                  grade,
                  countryCode: profile?.countryCode,
                  topicContext: topicCurriculumContext,
                  subject: subjectSlug || 'math',
                  expression: originalExercise,
                });
                const resolvedObjective = objectiveResolution.objective;
                const studentContext = buildUnifiedStudentContext({
                  learnerId: user?.id,
                  countryCode: profile?.countryCode,
                  grade,
                  language,
                  subject: subjectSlug || 'math',
                  objectiveId: resolvedObjective?.id,
                  objective: resolvedObjective?.text,
                  learningObjective: resolvedObjective?.text,
                  topicId: resolvedObjective ? topicId : undefined,
                });
                const routeReasons = getUnifiedTutorFallbackReasons({
                  flagEnabled: UNIFIED_TUTOR_EXPLAIN_FLAG,
                  hostname: typeof window === 'undefined' ? '' : window.location.hostname,
                  isDev: import.meta.env.DEV,
                  language,
                  practiceAvailable: Boolean(interactivePractice),
                  safeExampleAvailable: Boolean(safeExpression),
                  learnerId: user?.id,
                  countryCode: profile?.countryCode,
                  grade,
                  subject: subjectSlug || 'math',
                  topicId: resolvedObjective ? topicId : undefined,
                  objectiveId: resolvedObjective?.id,
                  objectiveResolutionReason: objectiveResolution.reason,
                });
                const useUnifiedTutor = routeReasons.length === 0
                  && isUnifiedTutorExplainEnabled()
                  && Boolean(hasMinimumUnifiedStudentContext(studentContext));
                if (topicId && (topicObjectivesLoading || topicContextLoading)) {
                  return <div className="p-4 text-sm" role="status" data-testid="unified-tutor-routing-pending">{language === 'fr' ? 'Préparation de l’explication…' : 'Preparing the explanation…'}</div>;
                }
                if (useUnifiedTutor && interactivePractice && safeExpression && studentContext) {
                  return <React.Suspense fallback={<div className="p-4 text-sm" role="status">{language === 'fr' ? 'Préparation de l’explication…' : 'Preparing the explanation…'}</div>}>
                    <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="unified" data-fallback-reasons="">
                      <UnifiedExplainSession
                        key={`${studentContext.learnerId}:${homeworkSourceId || homeworkTitle || originalExercise}`}
                        initialExpression={safeExpression}
                        studentContext={studentContext}
                        originalHomeworkText={originalExercise}
                        onRetryOriginal={onRetryOriginal || handleTryAgain}
                      />
                    </div>
                  </React.Suspense>;
                }
                return interactivePractice ? (
                  <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="legacy" data-fallback-reasons={routeReasons.join(',')}>
                    <div className="min-h-0 flex-1 overflow-y-auto space-y-3">
                      <InteractiveStudentSession
                        practice={interactivePractice}
                        language={language === 'fr' ? 'fr' : 'en'}
                        onRetryOriginal={onRetryOriginal || handleTryAgain}
                      />
                      <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                        {interactivePractice.retryPrompt}
                      </div>
                    </div>
                  </div>
                ) : <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="legacy" data-fallback-reasons={routeReasons.join(',')}><TwoCards
                  s={sections}
                  topicId={topicId}
                  subjectSlug={subjectSlug}
                  topicSlug={topicSlug}
                  onClose={onClose}
                  onRetryOriginal={handleTryAgain}
                  onStartGeneratedPractice={setGeneratedPractice}
                /></div>;
              })()}
            </div>
          ) : (
            <>
              {console.log('[ExplanationModal] No sections available, showing fallback')}
              <div className="text-center text-muted-foreground">
                <p>{t('exercises.explanation.empty.no_data')}</p>
                <p className="text-xs mt-2">{t('exercises.explanation.empty.sections')}: {sections ? t('common.present') : t('common.none')}</p>
              </div>
            </>
          )}
        </div>

        {!sections && (
          <div className="shrink-0 border-t border-border p-5">
            {import.meta.env.DEV && (
              <div className="mb-4 text-xs text-muted-foreground">
                <button 
                  onClick={() => console.log("[Explain] sections", sections)}
                  className="hover:text-foreground transition-colors"
                >
                  {t('exercises.explanation.debug.log_sections')}
                </button>
                <span className="mx-2">•</span>
                <button 
                  onClick={() => alert(t('exercises.explanation.debug.help_message'))}
                  className="hover:text-foreground transition-colors"
                >
                  {t('exercises.explanation.debug.help')}
                </button>
              </div>
            )}
            <Button 
              onClick={handleTryAgain}
              className="w-full"
              size="lg"
            >
              {t('exercises.try_again', { xp: 5 })}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
