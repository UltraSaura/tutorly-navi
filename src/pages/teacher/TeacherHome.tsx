import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { useTeacherClasses } from '@/hooks/useTeacherClasses';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, BookOpen, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link, useNavigate } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { PageMeta } from '@/components/seo/PageMeta';

import { sortedClasses } from '@/components/teacher/classNavigation';

export default function TeacherHome() {
  const ui = useInterfaceTranslation();
  const { data, isLoading, isError, refetch } = useTeacherClasses();
  const classes = sortedClasses(data?.classes ?? []);
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map(i => <Skeleton key={i} className="h-32" />)}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="space-y-2">
        <p>{ui('Classes could not be loaded.')}</p>
        <Button onClick={() => void refetch()}>{ui('Retry')}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageMeta title={ui("Teacher Home")} description={ui("Your teacher dashboard — classes, students, and recent activity at a glance.")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-bold">{ui("Welcome Back!")}</h1>
        <p className="text-muted-foreground">{ui("Manage your classes and track student progress")}</p></div>
        <Button onClick={() => navigate('/teacher/classes?create=1')}><Plus className="mr-2 h-4 w-4"/>{ui("New Class")}</Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{ui("Total Classes")}</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{classes.length}</div>
          </CardContent>
        </Card>

        {data?.totalStudents != null && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{ui("Total Students")}</CardTitle>
              <BookOpen className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{data.totalStudents}</div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Classes List */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold">{ui("My Classes")}</h2>
          <Button onClick={() => navigate('/teacher/classes')}>
            {ui("View All")}
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.slice(0, 6).map(cls => (
            <Card key={cls.id} className="relative hover:shadow-lg transition-shadow">
              <CardHeader>
                <CardTitle><Link className="after:absolute after:inset-0 hover:underline" to={`/teacher/classes/${cls.id}`}>{cls.name}</Link></CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  {cls.student_count} {ui("students")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {cls.level_code} | {cls.school_year}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {classes.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center">
              <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">{ui("No classes yet")}</h3>
              <p className="text-muted-foreground mb-4">{ui("Create your first class to get started")}</p>
              <Button onClick={() => navigate('/teacher/classes?create=1')}>{ui("Create Class")}</Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
