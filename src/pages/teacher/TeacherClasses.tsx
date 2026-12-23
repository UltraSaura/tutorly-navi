import { useState } from 'react';
import CreateClassForm from '@/components/teacher/CreateClassForm';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { useTeacherClasses } from '@/hooks/useTeacherClasses';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { matchesClassSearch, sortedClasses } from '@/components/teacher/classNavigation';
import { Button } from '@/components/ui/button';
import { Plus, Users, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { PageMeta } from '@/components/seo/PageMeta';

export default function TeacherClasses() {
  const ui = useInterfaceTranslation();
  const { data, isLoading, isError, refetch } = useTeacherClasses();
  const classes = sortedClasses(data?.classes ?? []);
  const [params, setParams] = useSearchParams();
  const creating = params.get('create') === '1';
  const [search, setSearch] = useState('');
  const visible = classes.filter(item => matchesClassSearch(item, search));
  function setCreating(value: boolean) {
    const next = new URLSearchParams(params);
    if (value) next.set('create', '1'); else next.delete('create');
    setParams(next);
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-32" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageMeta title={ui("Classes")} description={ui("Manage your classes and enrolled students on Stuwy.")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{ui("My Classes")}</h1>
          <p className="text-muted-foreground">{ui("Manage and view all your classes")}</p>
        </div>
        <Button onClick={() => setCreating(true)} disabled={creating}>
          <Plus className="w-4 h-4 mr-2" />
          {ui("New Class")}
        </Button>
      </div>

      {creating && <CreateClassForm onCancel={() => setCreating(false)} />}
      {isError && (
        <div role="alert" className="space-y-2">
          <p>{ui('Classes could not be loaded.')}</p>
          <Button variant="outline" onClick={() => void refetch()}>{ui('Retry')}</Button>
        </div>
      )}

      {!!classes.length && <div className="relative max-w-sm">
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden/>
        <Input aria-label={ui('Search classes')} placeholder={ui('Search classes')} value={search} onChange={event => setSearch(event.target.value)} className="pl-9"/>
      </div>}
      {!!classes.length && !visible.length && <p role="status" className="text-muted-foreground">{ui('No matching classes')}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map(cls => (
          <Card key={cls.id} className="relative hover:shadow-lg transition-shadow">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <Link className="after:absolute after:inset-0 hover:underline" to={`/teacher/classes/${cls.id}`}>{cls.name}</Link>
                <Users className="w-5 h-5 text-muted-foreground" />
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{ui("Students:")}</span>
                <span className="font-medium">{cls.student_count}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{ui("Level:")}</span>
                <span className="font-medium">{cls.level_code || 'N/A'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{ui("Year:")}</span>
                <span className="font-medium">{cls.school_year || 'N/A'}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {!isError && !creating && classes.length === 0 && (
        <Card>
          <CardContent className="p-12 text-center">
            <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-semibold mb-2">{ui("No classes yet")}</h3>
            <p className="text-muted-foreground mb-4">{ui("Create your first class to get started")}</p>
            <Button onClick={() => setCreating(true)} disabled={creating}>
              <Plus className="w-4 h-4 mr-2" />
              {ui("Create Class")}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
