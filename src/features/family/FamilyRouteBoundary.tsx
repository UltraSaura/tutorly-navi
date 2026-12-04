import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useFamilyProfile } from '@/context/FamilyProfileContext';
import { useAuth } from '@/context/AuthContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Loader2 } from 'lucide-react';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useTeacherAuth } from '@/hooks/useTeacherAuth';

export function FamilyRouteBoundary({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const family = useFamilyProfile();
  const { pathname, hash } = useLocation();
  const { isAdmin, isLoading: adminLoading } = useAdminAuth(pathname.startsWith('/admin'));
  const { canAccessTeacherPortal, loading: teacherLoading } = useTeacherAuth(pathname.startsWith('/teacher'));
  const ui = useInterfaceTranslation();
  const { loading, busy, switchProfile } = family;
  const joiningClass = pathname === '/join-class';
  const publicRoute = pathname === '/auth' || pathname === '/logout';
  const parentRoute = pathname === '/guardian' || pathname.startsWith('/guardian/');
  const requestingAdminRoute = pathname.startsWith('/admin');
  const requestingTeacherRoute = pathname.startsWith('/teacher');
  const adminRoute = requestingAdminRoute && (isAdmin || adminLoading);
  const teacherRoute = requestingTeacherRoute && (canAccessTeacherPortal || teacherLoading);
  const chooser = pathname === '/family';
  const forbidden = family.isFamily && Boolean(family.activeProfile) &&
    (chooser || (family.activeProfile?.kind === 'parent' && !parentRoute && !joiningClass && !adminRoute && !requestingTeacherRoute) ||
      (family.activeProfile?.kind === 'child' && (parentRoute || pathname.startsWith('/admin') || pathname.startsWith('/teacher') || pathname === '/management')));
  useEffect(() => {
    if (forbidden && !loading && !busy) void switchProfile().catch(() => {});
  }, [forbidden, loading, busy, switchProfile]);
  if (forbidden && busy) return <div className="min-h-screen grid place-items-center p-6" role="status">{ui('family.busy')}</div>;
  if (requestingAdminRoute && adminLoading) return <div className="min-h-screen grid place-items-center" role="status"><Loader2 className="h-8 w-8 animate-spin" aria-label="Loading" /></div>;
  if (requestingTeacherRoute && teacherLoading) return <div className="min-h-screen grid place-items-center" role="status"><Loader2 className="h-8 w-8 animate-spin" aria-label="Loading" /></div>;
  if (family.loading && user) return <div className="min-h-screen grid place-items-center" role="status"><Loader2 className="h-8 w-8 animate-spin" aria-label="Loading" /></div>;
  if (!user && (chooser || parentRoute)) return <Navigate to="/auth" replace />;
  if (family.isFamily && !publicRoute) {
    if (forbidden || (!family.activeProfile && !chooser)) return <Navigate to="/family" replace state={joiningClass ? { returnTo: pathname + hash } : undefined} />;
    if (family.error && !chooser) return <Navigate to="/family" replace />;
  }
  if (!family.isFamily && chooser) return <Navigate to="/" replace />;
  return <div key={family.epoch} className="contents">{children}</div>;
}
