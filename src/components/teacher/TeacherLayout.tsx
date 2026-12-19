import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { useState } from 'react';
import { Outlet, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { useTeacherAuth } from '@/hooks/useTeacherAuth';
import { useTeacherClasses } from '@/hooks/useTeacherClasses';
import { Home, Users, Menu, LogOut, Plus, Search, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { PortalNotifications } from '@/features/teacherPortal/PortalNotifications';
import { matchesClassSearch, sortedClasses } from './classNavigation';

function TeacherNav({ onNavigate, onSignOut }: { onNavigate?: () => void; onSignOut: () => void }) {
  const ui = useInterfaceTranslation();
  const { data, isLoading, isError, refetch } = useTeacherClasses();
  const [search, setSearch] = useState('');
  const classes = sortedClasses(data?.classes ?? []);
  const visible = classes.filter(item => matchesClassSearch(item, search));
  const linkStyle = ({ isActive }: { isActive: boolean }) => cn(
    'flex min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
    isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
  );

  return <>
    <nav aria-label={ui('Teacher navigation')} className="min-h-0 flex-1 overflow-y-auto p-3">
      <NavLink to="/teacher" end onClick={onNavigate} className={linkStyle}><Home className="h-5 w-5 shrink-0"/>{ui('Home')}</NavLink>
      <div className="mt-4 flex items-center gap-1">
        <NavLink to="/teacher/classes" end onClick={onNavigate} className={({ isActive }) => cn(linkStyle({ isActive }), 'flex-1')}>
          <Users className="h-5 w-5 shrink-0"/>{ui('My Classes')}
        </NavLink>
        <Button asChild size="icon" variant="ghost" className="shrink-0" title={ui('New Class')}>
          <NavLink to="/teacher/classes?create=1" aria-label={ui('New Class')} onClick={onNavigate}><Plus className="h-5 w-5"/></NavLink>
        </Button>
      </div>
      {classes.length > 6 && <div className="relative my-2">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden/>
        <Input aria-label={ui('Search classes')} placeholder={ui('Search classes')} value={search} onChange={event => setSearch(event.target.value)} className="h-9 pl-8 text-sm"/>
      </div>}
      {isLoading && <p role="status" className="px-3 py-2 text-sm text-muted-foreground">{ui('Loading...')}</p>}
      {isError && <div className="px-3 py-2 text-sm"><p role="alert">{ui('Classes could not be loaded.')}</p><Button variant="link" className="h-auto p-0" onClick={() => void refetch()}>{ui('Retry')}</Button></div>}
      <ul className="ml-3 mt-2 space-y-1 border-l pl-2">
        {visible.map(cls => <li key={cls.id}>
          <NavLink to={`/teacher/classes/${cls.id}`} onClick={onNavigate} title={cls.name}
            className={({ isActive }) => cn('flex min-w-0 items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors', isActive ? 'bg-primary font-semibold text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
            <BookOpen className="h-4 w-4 shrink-0"/>
            <span className="min-w-0 flex-1"><span className="block truncate">{cls.name}</span>{cls.school_year && <span className="block text-xs font-normal opacity-80">{cls.school_year}</span>}</span>
          </NavLink>
        </li>)}
      </ul>
      {!isLoading && !isError && !classes.length && <p className="px-3 py-2 text-sm text-muted-foreground">{ui('No classes yet')}</p>}
      {!!classes.length && !visible.length && <p className="px-3 py-2 text-sm text-muted-foreground">{ui('No matching classes')}</p>}
    </nav>
    <div className="shrink-0 border-t p-3"><Button variant="outline" onClick={onSignOut} className="w-full"><LogOut className="mr-2 h-4 w-4"/>{ui('Sign Out')}</Button></div>
  </>;
}

export default function TeacherLayout() {
  const ui = useInterfaceTranslation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { canAccessTeacherPortal, loading } = useTeacherAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
      toast({ title: ui('Signed out successfully') });
      navigate('/auth');
    } catch (error) {
      console.error('Error signing out:', error);
      toast({ title: ui('Error signing out'), variant: 'destructive' });
    }
  };

  if (loading) return <div className="flex min-h-screen items-center justify-center"><div className="h-12 w-12 animate-spin rounded-full border-b-2 border-primary"/></div>;
  if (!canAccessTeacherPortal) return <Navigate to="/auth" replace/>;

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed left-0 top-0 hidden h-full w-64 flex-col border-r bg-card md:flex">
        <div className="shrink-0 border-b px-5 py-5"><h2 className="text-xl font-bold">{ui('Teacher Portal')}</h2></div>
        <TeacherNav onSignOut={handleSignOut}/>
      </aside>

      <header className="sticky top-0 z-40 border-b bg-card px-4 py-2 md:hidden [body:has([data-testid=staging-environment-indicator])_&]:pt-12 [body:has([data-testid=local-environment-indicator])_&]:pt-12">
        <div className="flex items-center gap-3">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild><Button variant="ghost" size="icon" aria-label={ui('Teacher navigation')}><Menu className="h-6 w-6"/></Button></SheetTrigger>
            <SheetContent side="left" className="flex h-full w-72 flex-col gap-0 p-0">
              <div className="shrink-0 border-b p-5"><SheetTitle>{ui('Teacher Portal')}</SheetTitle></div>
              <TeacherNav onNavigate={() => setIsMobileMenuOpen(false)} onSignOut={handleSignOut}/>
            </SheetContent>
          </Sheet>
          <h2 className="flex-1 font-bold">{ui('Teacher Portal')}</h2><PortalNotifications/>
        </div>
      </header>

      <main className="min-w-0 p-4 md:ml-64 md:p-6">
        <div className="hidden justify-end -mt-2 mb-3 md:flex [body:has([data-testid=staging-environment-indicator])_&]:mt-5 [body:has([data-testid=local-environment-indicator])_&]:mt-5"><PortalNotifications/></div>
        <Outlet/>
      </main>
    </div>
  );
}
