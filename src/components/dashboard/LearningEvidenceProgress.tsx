import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useLearner } from '@/context/FamilyProfileContext';
import { supabase } from '@/integrations/supabase/client';
import { getLearningEvidenceSnapshot, learningEvidenceEnabled } from '@/services/learningEvidence';

type CurriculumTopic = {
  id: string; name: string; slug: string; curriculum_subject_id: string | null;
  topic_objective_links?: Array<{ objective_id: string }>;
  learning_categories?: { subjects?: { slug?: string | null; name?: string | null } | null } | null;
};

/** Evidence-backed student progress, scoped to the currently selected learner and explicit curriculum links. */
export function LearningEvidenceProgress() {
  const { user } = useLearner();
  const query = useQuery({
    queryKey: ['learning-evidence-progress', user?.id],
    enabled: Boolean(user?.id && learningEvidenceEnabled),
    queryFn: async () => {
      const [{ data: profile, error: profileError }, snapshot] = await Promise.all([
        supabase.from('users').select('curriculum_country_code,curriculum_level_code').eq('id', user!.id).maybeSingle(),
        getLearningEvidenceSnapshot(user!.id),
      ]);
      if (profileError) throw profileError;
      if (!profile?.curriculum_country_code || !profile.curriculum_level_code) return { snapshot, topics: [] as CurriculumTopic[] };
      const { data: topics, error } = await supabase.from('topics')
        .select('id,name,slug,curriculum_subject_id,topic_objective_links(objective_id),learning_categories(subjects(slug,name))')
        .eq('curriculum_country_code', profile.curriculum_country_code)
        .eq('curriculum_level_code', profile.curriculum_level_code).eq('is_active', true);
      if (error) throw error;
      return { snapshot, topics: (topics ?? []) as CurriculumTopic[] };
    },
    staleTime: 30_000,
  });
  if (!learningEvidenceEnabled || !user?.id || query.isLoading || !query.data || query.data.snapshot.availability !== 'available') return null;
  const { historical, recent } = query.data.snapshot;
  const mappedIds = new Set(query.data.topics.flatMap((topic) => (topic.topic_objective_links ?? []).map((link) => link.objective_id)));
  const historicalIds = new Set(historical.historicallyMasteredObjectiveIds.filter((id) => mappedIds.has(id)));
  const recentNeedIds = new Set([...recent.reinforcementObjectiveIds, ...recent.assistedObjectiveIds].filter((id) => mappedIds.has(id)));
  const recentIndependentIds = new Set([...recent.independentObjectiveIds, ...recent.transferObjectiveIds].filter((id) => mappedIds.has(id)));
  const candidates = query.data.topics.map((topic) => {
    const ids = (topic.topic_objective_links ?? []).map((link) => link.objective_id).filter((id) => mappedIds.has(id));
    const needs = ids.filter((id) => recentNeedIds.has(id)).length;
    const mastered = ids.filter((id) => historicalIds.has(id) && !recentNeedIds.has(id)).length;
    return { topic, needs, mastered, total: ids.length };
  }).filter((item) => item.total > 0)
    .sort((a, b) => b.needs - a.needs || a.mastered - b.mastered || a.topic.name.localeCompare(b.topic.name));
  const recommendations = candidates.filter((item) => item.needs > 0 || item.mastered < item.total).slice(0, 3);
  const exposed = historical.exposedObjectiveIds.filter((id) => mappedIds.has(id)).length;
  const assisted = historical.assistedObjectiveIds.filter((id) => mappedIds.has(id)).length;
  return <section className="rounded-xl border bg-card p-5 space-y-4" aria-label="Progression fondée sur les activités">
    <div><h2 className="text-lg font-semibold">Tes apprentissages</h2><p className="text-sm text-muted-foreground">Les réussites aidées et les révisions récentes sont suivies séparément.</p></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      <Metric label="Réussites autonomes historiques" value={historicalIds.size} />
      <Metric label="Réussites autonomes récentes" value={recentIndependentIds.size} />
      <Metric label="À renforcer récemment" value={recentNeedIds.size} />
      <Metric label="En cours avec aide" value={assisted} />
      <Metric label="Découvert / observé" value={exposed} />
    </div>
    {recommendations.length > 0 && <div><h3 className="mb-2 font-medium">Pour continuer</h3><ul className="space-y-2">{recommendations.map(({ topic, needs }) => {
      const subjectSlug = topic.learning_categories?.subjects?.slug;
      return <li key={topic.id}>{subjectSlug ? <Link className="text-primary underline-offset-4 hover:underline" to={`/learning/${subjectSlug}/${topic.slug}`}>{topic.name}{needs > 0 ? ' · à renforcer' : ' · continuer'}</Link> : <span>{topic.name}{needs > 0 ? ' · à renforcer' : ' · continuer'}</span>}</li>;
    })}</ul></div>}
  </section>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-lg bg-muted/50 p-3"><div className="text-xl font-bold">{value}</div><div className="text-xs text-muted-foreground">{label}</div></div>;
}
