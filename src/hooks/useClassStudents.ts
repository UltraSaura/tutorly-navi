import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import type { StudentInClass } from '@/types/teacher';
import { supabase } from '@/integrations/supabase/client';

export function useClassStudents(classId: string | undefined) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['class-students', classId, user?.id],
    queryFn: async (): Promise<StudentInClass[]> => {
      if (!classId) return [];
      
      const params = new URLSearchParams({ classId });
      const { data, error } = await supabase.functions.invoke(
        `class-students?${params.toString()}`
      );
      
      if (error) throw error;
      return data.students || [];
    },
    enabled: Boolean(classId && user),
  });
}
