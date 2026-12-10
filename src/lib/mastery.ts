import { supabase } from '@/integrations/supabase/client';

export type ObjectiveMasterySnapshot = {
  status: 'not_started' | 'in_progress' | 'mastered';
  scorePercent: number;
  attemptsCount: number;
  lastAttemptAt: string | null;
};

/** Read the learner's existing topic/objective mastery row under the current RLS session. */
export async function getObjectiveMasterySnapshot(studentId: string, topicId: string, objectiveId: string): Promise<ObjectiveMasterySnapshot | null> {
  const { data, error } = await supabase.from('objective_mastery')
    .select('status,score_percent,attempts_count,last_attempt_at')
    .eq('student_id', studentId).eq('topic_id', topicId).eq('objective_id', objectiveId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    status: data.status as ObjectiveMasterySnapshot['status'],
    scorePercent: Number(data.score_percent ?? 0),
    attemptsCount: Number(data.attempts_count ?? 0),
    lastAttemptAt: data.last_attempt_at ?? null,
  };
}

/**
 * Update or create objective mastery record based on task results
 * 
 * Logic:
 * - Creates new record if none exists
 * - Updates existing record with the latest score; history is represented by attempts and learning evidence
 * - Sets status based on score_percent:
 *   - >= 80: mastered
 *   - 30-79: in_progress
 *   - < 30: in_progress (but not mastered)
 * 
 * @param params.studentId - The user ID of the student
 * @param params.topicId - The topic where this mastery was demonstrated
 * @param params.objectiveId - The objective being assessed
 * @param params.scorePercent - Score from 0-100 based on task results
 * @param params.countryCode - Optional curriculum country code
 * @param params.levelCode - Optional curriculum level code
 */
export async function updateMasteryFromTaskResult({
  studentId,
  topicId,
  objectiveId,
  scorePercent,
  isIndependent = false,
  masteryThresholdPercent = 80,
  countryCode,
  levelCode,
}: {
  studentId: string;
  topicId: string;
  objectiveId: string;
  scorePercent: number;
  isIndependent?: boolean;
  masteryThresholdPercent?: number;
  countryCode?: string;
  levelCode?: string;
}) {
  // Clamp score to 0-100 range
  const clampedScore = Math.max(0, Math.min(100, scorePercent));
  
  // Determine status based on score
  let status: 'not_started' | 'in_progress' | 'mastered';
  if (clampedScore >= masteryThresholdPercent && isIndependent) {
    status = 'mastered';
  } else if (clampedScore >= 30) {
    status = 'in_progress';
  } else {
    status = 'in_progress'; // Keep in_progress even for low scores
  }
  
  // Check if record exists
  const { data: existingRecord } = await supabase
    .from('objective_mastery')
    .select('id, score_percent, attempts_count')
    .eq('student_id', studentId)
    .eq('topic_id', topicId)
    .eq('objective_id', objectiveId)
    .single();
  
  if (existingRecord) {
    // Keep the latest result visible so an old high score cannot hide recent difficulty.
    const newScore = clampedScore;
    const newStatus = newScore >= masteryThresholdPercent && isIndependent ? 'mastered' : 'in_progress';
    
    const { error } = await supabase
      .from('objective_mastery')
      .update({
        score_percent: newScore,
        status: newStatus,
        attempts_count: existingRecord.attempts_count + 1,
        last_attempt_at: new Date().toISOString(),
      })
      .eq('id', existingRecord.id);
    
    if (error) throw error;
    
    console.log('[Mastery] Updated objective mastery:', {
      studentId,
      objectiveId,
      topicId,
      newScore,
      newStatus,
      attempts: existingRecord.attempts_count + 1,
    });
  } else {
    // INSERT: Create new record
    const { error } = await supabase
      .from('objective_mastery')
      .insert({
        student_id: studentId,
        topic_id: topicId,
        objective_id: objectiveId,
        score_percent: clampedScore,
        status,
        attempts_count: 1,
        last_attempt_at: new Date().toISOString(),
        country_code: countryCode || null,
        level_code: levelCode || null,
      });
    
    if (error) throw error;
    
    console.log('[Mastery] Created objective mastery:', {
      studentId,
      objectiveId,
      topicId,
      score: clampedScore,
      status,
    });
  }
}

/**
 * Calculate score percentage from task results
 * 
 * @param taskResults - Array of task results with is_correct boolean
 * @returns Score percentage (0-100)
 */
export function calculateScoreFromTasks(taskResults: Array<{ is_correct: boolean }>) {
  if (taskResults.length === 0) return 0;
  
  const correctCount = taskResults.filter(r => r.is_correct).length;
  return Math.round((correctCount / taskResults.length) * 100);
}
