import { useFamilyProfile } from '@/context/FamilyProfileContext';
import { useAuth } from '@/context/AuthContext';
import { useUserContext } from '@/hooks/useUserContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isAdministratorRole, permissionsForRoles, type AdminPermission } from '@/lib/admin/permissions';

export const useAdminAuth = (enabled = true) => {
  const { user, loading: authLoading } = useAuth();
  const family = useFamilyProfile();

  const { data: userRoles, isLoading, refetch: refetchRoles } = useQuery({
    // Family profile transitions change which roles RLS may reveal. Keep role
    // results isolated across those transitions instead of reusing a locked
    // child-profile result after the parent profile has been unlocked.
    queryKey: ['user-roles', user?.id, family.epoch],
    queryFn: async () => {
      if (!user?.id) return null;

      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id);

      if (error || !data) return null;
      return data.map(r => r.role);
    },
    enabled: !!user?.id && enabled,
    staleTime: 0,
  });

  const roles = userRoles || [];
  const permissions = permissionsForRoles(roles);
  // Family RLS already hides administrator roles while locked or in child
  // mode. An unlocked parent profile can therefore use its real admin role.
  const isAdmin = roles.some(isAdministratorRole);
  // A tester can preview curriculum levels but never inherits admin access.
  const isTester = !family.isFamily && (userRoles?.includes('tester') ?? false);
  const canPreviewSchoolLevels = isAdmin || isTester;
  const isAuthenticated = !!user;
  // Only consider loading if auth is loading OR if user exists and we're fetching their context
  const isLoading_ = authLoading || (!!user && enabled && isLoading);

  return {
    isAdmin,
    isTester,
    canPreviewSchoolLevels,
    isAuthenticated,
    canAccessAdmin: isAuthenticated && isAdmin,
    isLoading: isLoading_,
    userRoles: roles,
    permissions,
    hasPermission: (permission: AdminPermission) => permissions.has(permission),
    refreshPermissions: refetchRoles,
  };
};
