import type { LearningEvidenceSnapshot } from '@/services/learningEvidence';

export type EvidenceCurriculumTopic = {
  id: string;
  name: string;
  slug: string;
  subjectSlug?: string | null;
  objectiveIds: string[];
};

export function projectLearningEvidenceProgress(topics: EvidenceCurriculumTopic[], snapshot: LearningEvidenceSnapshot) {
  const mappedIds = new Set(topics.flatMap((topic) => topic.objectiveIds));
  const historicalIds = new Set(snapshot.historical.historicallyMasteredObjectiveIds.filter((id) => mappedIds.has(id)));
  const recentNeedIds = new Set([...snapshot.recent.reinforcementObjectiveIds, ...snapshot.recent.assistedObjectiveIds].filter((id) => mappedIds.has(id)));
  const recentIndependentIds = new Set([...snapshot.recent.independentObjectiveIds, ...snapshot.recent.transferObjectiveIds].filter((id) => mappedIds.has(id)));
  const projectedTopics = topics.map((topic) => {
    const ids = topic.objectiveIds.filter((id) => mappedIds.has(id));
    const needs = ids.filter((id) => recentNeedIds.has(id)).length;
    const mastered = ids.filter((id) => historicalIds.has(id) && !recentNeedIds.has(id)).length;
    return { topic, needs, mastered, total: ids.length };
  }).filter((item) => item.total > 0)
    .sort((a, b) => b.needs - a.needs || a.mastered - b.mastered || a.topic.name.localeCompare(b.topic.name));

  return {
    historicalMasteryCount: historicalIds.size,
    recentReinforcementCount: recentNeedIds.size,
    recentIndependentCount: recentIndependentIds.size,
    assistedCount: snapshot.historical.assistedObjectiveIds.filter((id) => mappedIds.has(id)).length,
    exposureCount: snapshot.historical.exposedObjectiveIds.filter((id) => mappedIds.has(id)).length,
    recommendations: projectedTopics.filter((item) => item.needs > 0 || item.mastered < item.total).slice(0, 3),
  };
}
