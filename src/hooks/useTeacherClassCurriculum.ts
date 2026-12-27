import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/integrations/supabase/client';

export const isGeneralistPrimary = (country: string, level: string) =>
  country.toLowerCase() === 'fr' && ['cp', 'ce1', 'ce2', 'cm1', 'cm2'].includes(level.toLowerCase());

export function classSubject(country: string, level: string, subject: string): string | null {
  return isGeneralistPrimary(country, level) ? null : subject || null;
}

// Keep school-level options independent of the lesson bundle and its objective pagination.
// Preserve actual stored codes so the class-creation RPC validates exactly the same levels.
export async function loadTeacherCountries() {
  const { data, error } = await supabase.from('countries').select('code,name').order('name');
  if (error) throw error;
  return (data ?? []).map(row => ({ id: row.code.toLowerCase(), name: row.name }));
}

export async function loadTeacherLevels(country: string) {
  const { data, error } = await supabase.from('school_levels')
    .select('level_code,level_name,sort_order').ilike('country_code', country).order('sort_order');
  if (error) throw error;
  const levels = new Map<string, { id: string; label: string }>();
  for (const row of data ?? []) {
    const id = row.level_code.toLowerCase();
    if (!levels.has(id)) levels.set(id, { id, label: row.level_name });
  }
  return [...levels.values()];
}

export async function loadTeacherSubjects(country: string, level: string) {
  const { data, error } = await supabase.from('subjects').select('id,name')
    .ilike('country_code', country).eq('is_active', true).order('order_index');
  if (error) throw error;
  // Match the server's existence check; never infer eligibility from a truncated objective list.
  const available = await Promise.all((data ?? []).map(async subject => {
    const { data: objectives, error: objectiveError } = await supabase.from('objectives')
      .select('id').eq('subject_id_uuid', subject.id).ilike('level', level).limit(1);
    if (objectiveError) throw objectiveError;
    return objectives?.length ? [{ id: subject.id, label: subject.name }] : [];
  }));
  return available.flat();
}

export function useTeacherClassCurriculum(country: string, level: string) {
  const { user } = useAuth();
  const countries = useQuery({
    queryKey: ['teacher-class-countries', user?.id],
    enabled: Boolean(user),
    queryFn: loadTeacherCountries,
  });
  const levels = useQuery({
    queryKey: ['teacher-class-levels', user?.id, country],
    enabled: Boolean(user && country),
    queryFn: () => loadTeacherLevels(country),
  });
  const subjects = useQuery({
    queryKey: ['teacher-class-subjects', user?.id, country, level],
    enabled: Boolean(user && country && level && !isGeneralistPrimary(country, level)),
    queryFn: () => loadTeacherSubjects(country, level),
  });
  return { countries, levels, subjects };
}
