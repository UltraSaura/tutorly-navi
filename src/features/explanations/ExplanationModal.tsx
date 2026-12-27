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
import { buildUnifiedStudentContext, getUnifiedTutorRendererFallbackReasons, hasMinimumUnifiedRendererContext, isUnifiedTutorExplainEnabled, resolveUnifiedSimilarExample, selectUniqueTutorSkillMatch, UNIFIED_TUTOR_EXPLAIN_FLAG } from './unifiedTutorRouting';
import { useUserCurriculumProfile } from '@/hooks/useUserCurriculumProfile';
import { useActiveSchoolLevel } from '@/hooks/useActiveSchoolLevel';
import { resolveArithmeticCurriculumMatchForHomework } from '@/services/smartLearningResources';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';

const UnifiedExplainSession = React.lazy(() => import('@/pages/dev/UnifiedExplainPrototypePage').then(module => ({ default: module.UnifiedExplainSession })));

interface ExplanationModalProps {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  sections: TeachingSections | null;
  error: string | null;
  onTryAgain?: () => void;
  exerciseQuestion?: string;
  originalHomeworkAttempt?: { question: string; answer: string };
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
  originalHomeworkAttempt,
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
  const grade = schoolLevel.source === 'student_profile' ? schoolLevel.activeLevel : profile?.levelCode;
  const originalExercise = exerciseQuestion || sections?.exercise || '';
  const originalExpression = extractExpressionFromText(originalExercise) || '';
  const safeExpression = resolveUnifiedSimilarExample(originalExercise, '');
  const curriculumMatchQuery = useQuery({
    queryKey: ['unified-tutor-arithmetic-curriculum', user?.id, profile?.countryCode, grade, originalExpression],
    enabled: Boolean(open && isUnifiedTutorExplainEnabled() && safeExpression && user?.id && profile?.countryCode && grade),
    staleTime: 10 * 60 * 1000,
    retry: false,
    queryFn: () => resolveArithmeticCurriculumMatchForHomework({
      source: 'homework',
      subject: subjectSlug || 'math',
      gradeLevel: grade,
      country: profile?.countryCode,
      text: `Prompt: ${originalExpression}`,
      responseLanguage: language,
    }),
  });
  const curriculumSkillMatch = selectUniqueTutorSkillMatch(curriculumMatchQuery.data, {
    countryCode: profile?.countryCode,
    grade,
    subject: subjectSlug || 'math',
    expression: originalExpression,
  });
  const curriculumResolutionStatus = !safeExpression || !profile?.countryCode || !grade
    ? 'not_attempted'
    : curriculumMatchQuery.isLoading ? 'checking'
      : curriculumMatchQuery.isError ? 'unavailable'
        : curriculumSkillMatch ? 'resolved' : 'unresolved';
  const studentContext = buildUnifiedStudentContext({
    learnerId: user?.id,
    countryCode: profile?.countryCode,
    grade,
    language,
    subject: subjectSlug || 'math',
    curriculum: curriculumSkillMatch?.curriculum,
    curriculumVersion: curriculumSkillMatch?.curriculumVersion,
    objectiveId: curriculumSkillMatch?.objectiveId,
    objective: curriculumSkillMatch?.objectiveText,
    learningObjective: curriculumSkillMatch?.objectiveText,
    topicId: curriculumSkillMatch?.topicId,
  });
  const rendererReasons = getUnifiedTutorRendererFallbackReasons({
    flagEnabled: UNIFIED_TUTOR_EXPLAIN_FLAG,
    hostname: typeof window === 'undefined' ? '' : window.location.hostname,
    isDev: import.meta.env.DEV,
    language,
    safeExampleAvailable: Boolean(safeExpression),
    learnerId: user?.id,
    countryCode: profile?.countryCode,
    grade,
    subject: subjectSlug || 'math',
  });
  const useUnifiedTutor = rendererReasons.length === 0
    && isUnifiedTutorExplainEnabled()
    && Boolean(hasMinimumUnifiedRendererContext(studentContext));
  const curriculumPending = useUnifiedTutor && curriculumMatchQuery.isLoading;
  const artifactEligible = Boolean(curriculumSkillMatch?.topicId && curriculumSkillMatch.objectiveId);
  const evidenceEligible = artifactEligible;
  const [generatedPractice, setGeneratedPractice] = React.useState<QuizBank | null>(null);

  useEffect(() => {
    if (!open) return;

    document.body.classList.add('explanation-modal-open');
    document.documentElement.classList.add('explanation-modal-open');

    return () => {
      document.body.classList.remove('explanation-modal-open');
      document.documentElement.classList.remove('explanation-modal-open');
    };
  }, [open]);
  
  if (!open) return null;

  const handleTryAgain = () => {
    if (onTryAgain) {
      onTryAgain();
    }
    onClose();
  };

  return (
    <div className={useUnifiedTutor && studentContext ? "fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 p-0 md:items-center md:p-4" : "fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"}>
      <div className={useUnifiedTutor && studentContext ? "flex h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none border-0 bg-card shadow-lg md:h-[min(90dvh,820px)] md:max-w-5xl md:rounded-2xl md:border" : "flex h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg md:h-[85vh]"}>
        {!(useUnifiedTutor && studentContext) && <div className="flex shrink-0 items-center justify-between border-b border-border p-5">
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
        </div>}

        <div className={useUnifiedTutor && studentContext ? "min-h-0 flex-1 overflow-hidden" : generatedPractice ? "min-h-0 flex-1 overflow-hidden" : "min-h-0 flex-1 overflow-y-auto p-5"}>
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
          ) : useUnifiedTutor && studentContext && safeExpression ? (
            curriculumPending ? (
              <div className="p-4 text-sm" role="status" data-testid="unified-tutor-routing-pending">{language === 'fr' ? 'Vérification du programme et préparation de l’explication…' : 'Checking curriculum and preparing the explanation…'}</div>
            ) : (
              <React.Suspense fallback={<div className="p-4 text-sm" role="status">{language === 'fr' ? 'Préparation de l’explication…' : 'Preparing the explanation…'}</div>}>
                <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="unified" data-selected-renderer="unified" data-renderer-eligibility="eligible" data-curriculum-resolution={curriculumResolutionStatus} data-artifact-eligibility={artifactEligible ? 'eligible' : 'not-eligible'} data-evidence-eligibility={evidenceEligible ? 'eligible' : 'not-eligible'} data-content-source="pending" data-fallback-reasons="">
                  <UnifiedExplainSession
                    key={`${studentContext.learnerId}:${homeworkSourceId || homeworkTitle || originalExercise}`}
                    initialExpression={safeExpression}
                    studentContext={studentContext}
                    originalHomeworkText={originalExercise}
                    originalHomeworkAttempt={originalHomeworkAttempt}
                    onRetryOriginal={onRetryOriginal || handleTryAgain}
                    onClose={onClose}
                  />
                </div>
              </React.Suspense>
            )
          ) : error ? (
            <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="legacy" data-selected-renderer="legacy" data-renderer-eligibility="ineligible" data-curriculum-resolution={curriculumResolutionStatus} data-artifact-eligibility="not-eligible" data-evidence-eligibility="not-eligible" data-fallback-reasons={rendererReasons.join(',')}><p className="text-sm text-destructive">{error}</p></div>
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
                return interactivePractice ? (
                  <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="legacy" data-selected-renderer="legacy" data-renderer-eligibility="ineligible" data-curriculum-resolution={curriculumResolutionStatus} data-artifact-eligibility="not-eligible" data-evidence-eligibility="not-eligible" data-fallback-reasons={rendererReasons.join(',')}>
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
                ) : <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="legacy" data-selected-renderer="legacy" data-renderer-eligibility="ineligible" data-curriculum-resolution={curriculumResolutionStatus} data-artifact-eligibility="not-eligible" data-evidence-eligibility="not-eligible" data-fallback-reasons={rendererReasons.join(',')}><TwoCards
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
            <div className="contents" data-testid="unified-tutor-explanation-routing" data-route="legacy" data-selected-renderer="legacy" data-renderer-eligibility="ineligible" data-curriculum-resolution={curriculumResolutionStatus} data-artifact-eligibility="not-eligible" data-evidence-eligibility="not-eligible" data-fallback-reasons={rendererReasons.join(',')}>
              <div className="text-center text-muted-foreground">
                <p>{t('exercises.explanation.empty.no_data')}</p>
                <p className="text-xs mt-2">{t('exercises.explanation.empty.sections')}: {sections ? t('common.present') : t('common.none')}</p>
              </div>
            </div>
          )}
        </div>

        {!sections && !useUnifiedTutor && (
          <div className="shrink-0 border-t border-border p-5">
            {import.meta.env.DEV && (
              <div className="mb-4 text-xs text-muted-foreground">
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
