import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { getSubjectNameForSlug } from '@/utils/examSubjectMapping';
import { useNavigate } from 'react-router-dom';
import { useLearningSubjects } from '@/hooks/useLearningSubjects';
import { useUserCurriculumProfile } from '@/hooks/useUserCurriculumProfile';
import { useActiveSchoolLevel } from '@/hooks/useActiveSchoolLevel';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { BookOpen, CalendarDays, Play, Sparkles } from 'lucide-react';
import { useLanguage } from '@/context/SimpleLanguageContext';
import { SubjectPastelCard } from '@/components/learning/SubjectPastelCard';
import { CompactStreakChip } from '@/components/game';
import { useStudentStats } from '@/hooks/useStudentStats';
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard';
import { PageMeta } from '@/components/seo/PageMeta';
import { useLearner } from '@/context/FamilyProfileContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useRecommendations } from '@/hooks/useRecommendations';

const LearningPage = () => {
  const ui = useInterfaceTranslation();
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const { profile } = useUserCurriculumProfile();
  const { user } = useLearner();
  const activeSchoolLevel = useActiveSchoolLevel();
  const { data: subjects, isLoading, isError } = useLearningSubjects();
  const { data: stats } = useStudentStats();
  const { data: resume } = useQuery({
    queryKey: ['student-lesson-resume-card', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data: progress } = await supabase.from('user_learning_progress')
        .select('topic_id, progress_percentage, last_watched_position_seconds, updated_at')
        .eq('user_id', user!.id)
        .eq('progress_type', 'lesson_in_progress')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!progress?.topic_id) return null;
      const { data: topic } = await supabase.from('topics').select('id, name, slug, curriculum_subject_id').eq('id', progress.topic_id).maybeSingle();
      if (!topic) return null;
      const { data: subject } = await supabase.from('subjects').select('slug').eq('id', topic.curriculum_subject_id).maybeSingle();
      return { ...progress, topic, subjectSlug: subject?.slug ?? '' };
    },
    staleTime: 60_000,
  });
  const { data: recommendations = [] } = useRecommendations({ limit: 3 });

  if (isLoading) {
    return <div className="min-h-screen bg-gray-50 dark:bg-background pb-20">
        <div className="p-6 pb-4 bg-white dark:bg-card shadow-md">
          <Skeleton className="h-10 w-64 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="py-4">
          {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-24 mx-6 my-2 rounded-xl" />)}
        </div>
      </div>;
  }

  // Check if user has curriculum profile — show onboarding wizard instead of dead-end card
  if ((!profile?.countryCode || !profile?.levelCode) && !activeSchoolLevel.isPreviewing) {
    return <OnboardingWizard />;
  }

  // Check if no subjects available
  if (isError || !subjects || subjects.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-background flex items-center justify-center p-6">
        <Card className="max-w-md text-center">
          <CardContent className="pt-6">
            <BookOpen className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">
              {t('learning.noContent')}
            </h3>
            <p className="text-sm text-muted-foreground">
              {t('learning.noContentMessage')}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <div className="min-h-screen bg-gray-50 dark:bg-background pb-20 mx-[5px]">
      <PageMeta title={t('learning.libraryTitle')} description={t('learning.libraryDescription')} />
      {/* Header */}
      <header className="pt-6 pr-6 pb-4 pl-[20px] bg-[#253c7b] shadow-md">
        <div className="flex justify-between items-center">
          <h1 className="font-extrabold text-white text-xl">
            {t('learning.chooseSubject') || ui("Choose Your Subject")}
          </h1>
          <CompactStreakChip
            days={stats?.currentStreak ?? 0}
            active={Boolean(stats && (stats.activeToday || stats.streakAtRisk))}
            className="bg-white/15 text-white"
          />
        </div>
        
      </header>

      {(resume || recommendations.length > 0) && <section className="space-y-3 px-4 pt-4" aria-label={language.startsWith('fr') ? 'Continuer à apprendre' : 'Continue learning'}>
        <button type="button" className="flex w-full items-center gap-3 rounded-xl border border-teal-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-400 dark:bg-card" onClick={() => navigate('/calendar')}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-700"><CalendarDays className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-900 dark:text-white">{language.startsWith('fr') ? 'Planifier mes révisions' : 'Plan my study time'}</span><span className="block text-xs text-slate-500">{language.startsWith('fr') ? 'Évaluation, disponibilité et sessions recommandées' : 'Assessment, availability and recommended sessions'}</span></span>
        </button>
        {resume && <Card className="border-teal-200 bg-[#F2FBF8]">
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#12C6A0] text-slate-950"><Play className="h-5 w-5" fill="currentColor" /></div>
            <div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-wide text-teal-800">{language.startsWith('fr') ? 'Continuer' : 'Continue learning'}</p><p className="truncate font-extrabold text-slate-900">{resume.topic.name}</p><p className="text-xs text-slate-600">{Math.round(resume.progress_percentage ?? 0)}% · {language.startsWith('fr') ? 'reprendre au prochain exercice' : 'resume at the next exercise'}</p></div>
            {resume.subjectSlug && <button type="button" className="rounded-full bg-[#12C6A0] px-3 py-2 text-xs font-bold" onClick={() => navigate(`/learning/${resume.subjectSlug}/${resume.topic.slug}`)}>{language.startsWith('fr') ? 'Reprendre' : 'Resume'}</button>}
          </CardContent>
        </Card>}
        {recommendations.length > 0 && <Card><CardContent className="space-y-3 p-4"><p className="flex items-center gap-2 text-sm font-extrabold"><Sparkles className="h-4 w-4 text-amber-500" />{language.startsWith('fr') ? 'À faire ensuite' : 'Recommended next'}</p><div className="grid gap-2 sm:grid-cols-3">{recommendations.map((recommendation) => <button type="button" key={recommendation.topic_id} className="rounded-xl border bg-white p-3 text-left hover:border-teal-300" onClick={() => navigate(`/learning/${recommendation.subject_slug ?? recommendation.subject_id}/${recommendation.topic_slug}`)}><p className="line-clamp-2 text-sm font-bold">{recommendation.topic_name}</p><p className="mt-1 text-xs text-muted-foreground">{recommendation.in_progress_objectives > 0 ? (language.startsWith('fr') ? 'À renforcer' : 'Needs reinforcement') : (language.startsWith('fr') ? 'Nouvelle compétence' : 'New skill')}</p></button>)}</div></CardContent></Card>}
      </section>}

      {/* Subject List */}
      <main className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:gap-4">
        {subjects?.filter(({ subject, lessons_ready }) =>
          lessons_ready > 0 && (subject.display_context === 'learn' || subject.display_context === 'both')
        ).map(({
        subject,
        videos_ready,
        lessons_ready,
        lessons_completed
      }) => {
        const subjectName = getSubjectNameForSlug(subject.slug, language, subject.name);
        const subjectTitleFontSize = Math.max(subject.lesson_font_size ?? subject.font_size ?? 18, 12);
        const subjectTitleFontFamily = subject.lesson_font_family ?? subject.font_family ?? 'Poppins, sans-serif';
        return <SubjectPastelCard
          key={subject.id}
          slug={subject.slug}
          title={subjectName}
          iconName={subject.icon_name}
          iconImageUrl={subject.icon_image_url}
          colorScheme={subject.color_scheme}
          textColor={subject.lesson_text_color ?? subject.text_color}
          titleFontSize={subjectTitleFontSize}
          titleFontFamily={subjectTitleFontFamily}
          progress={videos_ready > 0 ? { completed: lessons_completed, total: videos_ready } : undefined}
          meta={videos_ready > 0 ? <p className="text-[10px] font-semibold text-slate-900/50">{lessons_completed}/{videos_ready} {t('learning.lessons')}</p> : undefined}
          onClick={() => navigate(`/learning/${subject.slug}`)}
        />;
      })}
      </main>
    </div>;
};
export default LearningPage;
