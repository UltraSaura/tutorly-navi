import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BookOpen, Lightbulb, AlertCircle, Wand2, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import type { LessonContent } from '@/types/learning';
import { useEffect } from 'react';
import { useGenerateLessonContent } from '@/hooks/useGenerateLessonContent';
import { LessonV2Player } from '@/components/learning/LessonV2Player';
import { LessonV21Path } from '@/components/learning/LessonV21Path';
import { parseLessonContent, parseLessonV21 } from '@/types/lesson-generator';
import { MathTextTree } from '@/components/math/MathText';

interface LessonContentStudentProps {
  topicId: string;
}

export function LessonContentStudent({ topicId }: LessonContentStudentProps) {
  const { t } = useTranslation();
  const generateLesson = useGenerateLessonContent();
  
  // Scroll to lesson section if URL has hash
  useEffect(() => {
    if (window.location.hash === '#lesson-section') {
      const timer = setTimeout(() => {
        const element = document.getElementById('lesson-section');
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 500);
      
      return () => clearTimeout(timer);
    }
  }, []);
  const { data: topic, isLoading } = useQuery({
    queryKey: ['topic-lesson-content', topicId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('topics')
        .select('name, curriculum_subject_id, lesson_content')
        .eq('id', topicId)
        .single();
      
      if (error) throw error;
      return data;
    },
  });
  const { data: publishedLessonVersion } = useQuery({
    queryKey: ['published-lesson-version', topicId],
    queryFn: async () => {
      const { data } = await supabase.from('topic_lesson_versions').select('id').eq('topic_id', topicId).eq('status', 'published').order('published_at', { ascending: false }).limit(1).maybeSingle();
      return data;
    },
    enabled: Boolean(topicId),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return <div className="p-4 text-center text-muted-foreground">{t('topic.loadingLesson')}</div>;
  }

  if (!topic?.lesson_content) {
    return (
      <div id="lesson-section" className="space-y-6">
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-500" />
              {t('topic.fullLesson')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <p className="text-muted-foreground">
              {t('topic.noLessonYet')}
            </p>
            <Button 
              onClick={() => generateLesson.mutate({ topicId })}
              disabled={generateLesson.isPending}
              size="lg"
            >
              {generateLesson.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {t('topic.generatingLesson')}
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4 mr-2" />
                  {t('topic.generateLesson')}
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground">
              {t('topic.generateLessonTime')}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const content = topic.lesson_content as unknown as LessonContent;
  const v2Content = parseLessonContent(topic.lesson_content);
  const v21Content = parseLessonV21(topic.lesson_content);

  if (v21Content) {
    return <div id="lesson-section" className="min-h-[460px]"><LessonV21Path topicId={topicId} topicName={(topic as { name?: string }).name ?? 'Leçon'} subjectId={(topic as { curriculum_subject_id?: string | null }).curriculum_subject_id ?? null} lesson={v21Content} lessonVersionId={publishedLessonVersion?.id ?? null} /></div>;
  }

  if (v2Content) {
    return (
      <div id="lesson-section" className="h-[calc(100dvh-132px)] min-h-[460px]">
        <LessonV2Player
          topicId={topicId}
          topicName={(topic as { name?: string }).name ?? 'Leçon'}
          subjectId={(topic as { curriculum_subject_id?: string | null }).curriculum_subject_id ?? null}
          lesson={v2Content}
          lessonVersionId={publishedLessonVersion?.id ?? null}
        />
      </div>
    );
  }

  const storedVersion = topic.lesson_content && typeof topic.lesson_content === 'object' && 'version' in topic.lesson_content
    ? topic.lesson_content.version
    : undefined;
  if (typeof storedVersion === 'string' && /^\d+\.\d+$/.test(storedVersion)) {
    return (
      <div id="lesson-section" data-testid="invalid-modern-lesson" role="alert" className="mx-auto max-w-2xl p-4">
        <Card className="border-amber-300">
          <CardHeader><CardTitle className="flex items-center gap-2"><AlertCircle className="h-5 w-5 text-amber-600" />Leçon indisponible</CardTitle></CardHeader>
          <CardContent>
            <p>Le contenu de cette leçon ne peut pas être affiché pour le moment. Demande à ton professeur de vérifier la leçon avant de réessayer.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <MathTextTree><div id="lesson-section" className="space-y-6">
      {/* Explanation */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-500" />
            {t('topic.whatYouNeedToKnow')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="whitespace-pre-wrap leading-relaxed">{content.explanation}</p>
        </CardContent>
      </Card>

      {/* Worked Example */}
      <Card className="bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-green-700 dark:text-green-400">
            <Lightbulb className="w-5 h-5" />
            {t('topic.seeAnExample')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="whitespace-pre-wrap leading-relaxed text-green-900 dark:text-green-100">
            {content.example}
          </p>
        </CardContent>
      </Card>

      {/* Common Mistakes */}
      {content.common_mistakes.length > 0 && (
        <Card className="bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertCircle className="w-5 h-5" />
              {t('topic.commonMistakes')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
        {content.common_mistakes.map((mistake, idx) => {
          const mistakeItem = mistake as any;
          const mistakeText = typeof mistake === 'string' 
            ? mistake 
            : mistakeItem.mistake || mistakeItem.tip || '';
          
          const mistakeWhy = typeof mistake === 'object' && mistake !== null && mistakeItem.why 
            ? mistakeItem.why 
            : null;
          
          const mistakeTip = typeof mistake === 'object' && mistake !== null && mistakeItem.tip 
            ? mistakeItem.tip 
            : null;
          
          return (
            <li key={idx} className="flex gap-3">
              <Badge variant="outline" className="h-fit mt-0.5">
                {idx + 1}
              </Badge>
              <div className="flex-1 space-y-1">
                <p className="text-amber-900 dark:text-amber-100 font-medium">
                  {mistakeText}
                </p>
                {mistakeWhy && (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    <span className="font-semibold">{t('topic.mistakeWhy')} </span>{mistakeWhy}
                  </p>
                )}
                {mistakeTip && (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    <span className="font-semibold">{t('topic.mistakeTip')} </span>{mistakeTip}
                  </p>
                )}
              </div>
            </li>
          );
        })}
            </ul>
          </CardContent>
        </Card>
      )}

      <Separator />
    </div></MathTextTree>
  );
}
