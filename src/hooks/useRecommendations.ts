import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useLearner } from '@/context/FamilyProfileContext';
import { useActiveSchoolLevel } from '@/hooks/useActiveSchoolLevel';
import type { RecommendedTopic, RecommendationOptions } from '@/types/recommendations';

interface RecommendationsResponse {
  recommendations: RecommendedTopic[];
  student_id: string;
  country_code: string;
  level_code: string;
}

type FallbackTopic = {
  id: string; name: string; slug: string; description?: string | null; estimated_duration_minutes?: number | null;
  curriculum_subject_id?: string | null; curriculum_domain_id?: string | null; curriculum_subdomain_id?: string | null;
  topic_objective_links?: Array<{ objective_id: string }>;
  learning_categories?: { subjects?: { id?: string; name?: string; slug?: string; color_scheme?: string } | null } | null;
};
type FallbackMastery = { objective_id: string; status: string; topic_id: string };

async function curriculumFallback(studentId: string, options: RecommendationOptions): Promise<RecommendedTopic[]> {
  const { data: profile } = await supabase.from('users').select('curriculum_country_code, curriculum_level_code').eq('id', studentId).maybeSingle();
  const levelCode = options.levelCode ?? profile?.curriculum_level_code;
  if (!profile?.curriculum_country_code || !levelCode) return [];
  let query = supabase.from('topics').select('id, name, slug, description, estimated_duration_minutes, curriculum_subject_id, curriculum_domain_id, curriculum_subdomain_id, learning_categories(subjects(id, name, slug, color_scheme)), topic_objective_links(objective_id)')
    .eq('curriculum_country_code', profile.curriculum_country_code).eq('curriculum_level_code', levelCode).eq('is_active', true);
  if (options.subjectId) query = query.eq('curriculum_subject_id', options.subjectId);
  if (options.excludeTopicId) query = query.neq('id', options.excludeTopicId);
  const { data: topics } = await query.limit(options.limit ?? 10);
  const fallbackTopics = (topics ?? []) as FallbackTopic[];
  const objectiveIds = fallbackTopics.flatMap((topic) => (topic.topic_objective_links ?? []).map((link) => link.objective_id));
  const { data: mastery } = objectiveIds.length ? await supabase.from('objective_mastery').select('objective_id, status, topic_id').eq('student_id', studentId).in('objective_id', objectiveIds) : { data: [] };
  const masteryByTopic = new Map<string, Set<string>>();
  ((mastery ?? []) as FallbackMastery[]).filter((row) => row.status === 'mastered').forEach((row) => { const set = masteryByTopic.get(row.topic_id) ?? new Set<string>(); set.add(row.objective_id); masteryByTopic.set(row.topic_id, set); });
  return fallbackTopics.filter((topic) => topic.topic_objective_links?.length).map((topic) => {
    const objectiveLinks = topic.topic_objective_links ?? [];
    const mastered = masteryByTopic.get(topic.id)?.size ?? 0;
    const subject = topic.learning_categories?.subjects;
    return {
      topic_id: topic.id, topic_name: topic.name, topic_slug: topic.slug, topic_description: topic.description ?? null,
      subject_id: subject?.id ?? '', subject_slug: subject?.slug ?? '', subject_name: subject?.name ?? '', subject_color: subject?.color_scheme ?? '#6366f1',
      domain_id: topic.curriculum_domain_id ?? null, domain_name: null, subdomain_id: topic.curriculum_subdomain_id ?? null, subdomain_name: null,
      total_objectives: objectiveLinks.length, mastered_objectives: mastered, in_progress_objectives: 0, not_started_objectives: Math.max(0, objectiveLinks.length - mastered),
      mastery_ratio: objectiveLinks.length ? mastered / objectiveLinks.length : 0, priority_score: objectiveLinks.length ? 1 - mastered / objectiveLinks.length : 0,
      estimated_duration_minutes: topic.estimated_duration_minutes ?? 10,
    };
  }).sort((a, b) => b.priority_score - a.priority_score || a.topic_name.localeCompare(b.topic_name)).slice(0, options.limit ?? 10);
}

/**
 * Fetch personalized recommendations from the edge function
 * Uses student's curriculum (country + level) to filter topics
 * Calculates priority_score = 1 - masteryRatio for each topic
 */
export function useRecommendations(options: RecommendationOptions = {}) {
  const { user } = useLearner();
  const activeSchoolLevel = useActiveSchoolLevel();
  const levelCode = activeSchoolLevel.isPreviewing ? activeSchoolLevel.normalizedLevel ?? undefined : undefined;
  const { subjectId, excludeTopicId, preferSameSubdomain, limit = 10 } = options;

  return useQuery({
    queryKey: ['recommendations', user?.id, subjectId, excludeTopicId, preferSameSubdomain, levelCode, limit],
    queryFn: async (): Promise<RecommendedTopic[]> => {
      if (!user?.id) return [];

      // Build query params
      const params = new URLSearchParams();
      if (subjectId) params.append('subjectId', subjectId);
      if (excludeTopicId) params.append('excludeTopicId', excludeTopicId);
      if (preferSameSubdomain) params.append('preferSameSubdomain', preferSameSubdomain);
      if (activeSchoolLevel.isPreviewing && levelCode) params.append('levelCode', levelCode);
      params.append('limit', limit.toString());

      const query = params.toString();
      const { data, error } = await supabase.functions.invoke(`recommendations${query ? `?${query}` : ''}`, {
        method: 'GET',
      });

      if (error) {
        console.warn('[useRecommendations] Falling back to curriculum ordering:', error);
        return curriculumFallback(user.id, { ...options, levelCode });
      }

      const response = data as RecommendationsResponse;
      return response.recommendations || [];
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/**
 * Get recommendations for topic page "What to do next"
 * Prefers topics in the same subdomain as the current topic
 */
export function useTopicNextSteps(currentTopicId: string | undefined, currentSubdomainId: string | undefined) {
  return useRecommendations({
    excludeTopicId: currentTopicId,
    preferSameSubdomain: currentSubdomainId,
    limit: 3,
  });
}

