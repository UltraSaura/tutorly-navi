import { useAuth } from '@/context/AuthContext';
import { useFamilyProfile } from '@/context/FamilyProfileContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const useTeacherAuth = (enabled = true) => {
  const { user, loading: authLoading } = useAuth();
  const family = useFamilyProfile();

  const { data: teacherData, isLoading } = useQuery({
    queryKey: ['teacher-auth', user?.id, family.epoch, family.activeProfile?.kind],
    queryFn: async () => {
      if (!user?.id) return null;

      const [{ data: teacher, error: teacherError }, { data: role, error: roleError }] = await Promise.all([
        supabase.from('teachers').select('id, user_id, department').eq('user_id', user.id).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'teacher').maybeSingle(),
      ]);

      // Keep revoked teacher accounts' profile and class records for audit and
      // reactivation, while requiring the explicit teacher role to enter.
      if (teacherError || roleError || !teacher || !role) return null;
      return teacher;
    },
    enabled: !!user?.id && enabled,
    staleTime: 0,
  });

  return {
    isTeacher: !!teacherData,
    isAuthenticated: !!user,
    canAccessTeacherPortal: !!user && !!teacherData,
    teacherId: teacherData?.id,
    loading: authLoading || (!!user && enabled && isLoading),
  };
};
