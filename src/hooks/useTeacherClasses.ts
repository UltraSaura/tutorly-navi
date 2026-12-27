import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import type { ClassWithStats } from '@/types/teacher';

export const teacherClassesKey = ['teacher-classes'] as const;

export function useTeacherClasses() {
  const { user } = useAuth();

  return useQuery({
    queryKey: [...teacherClassesKey, user?.id],
    enabled: Boolean(user),
    queryFn: async (): Promise<{ classes: ClassWithStats[]; totalStudents?: number }> => {
      const { data, error } = await supabase.functions.invoke('teacher-classes', { body: { action: 'list' } });
      if (error || data?.error) throw error ?? new Error(data.error);
      return data;
    },
  });
}
