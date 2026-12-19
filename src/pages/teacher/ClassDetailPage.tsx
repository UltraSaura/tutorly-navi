import { PrimaryClassSubjects } from '@/components/teacher/PrimaryClassSubjects';
import { isGeneralistPrimary } from '@/hooks/useTeacherClassCurriculum';
import type { ClassSubject } from '@/features/teacherPortal/classSubjects';
import { TeacherHomework } from '@/features/homework/TeacherHomework';
import ClassInvitation from '@/components/teacher/ClassInvitation';
import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { teacherClassesKey } from '@/hooks/useTeacherClasses';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { useParams, useNavigate } from 'react-router-dom';
import { useClassStudents } from '@/hooks/useClassStudents';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { PageMeta } from '@/components/seo/PageMeta';
import { ClassAnnouncements, EnrollmentRequests } from '@/features/teacherPortal/ClassManagementPanels';
import { TeacherPrivateMessages } from '@/features/teacherPortal/PrivateMessages';

export default function ClassDetailPage() {
  const { classId } = useParams();
  return <ClassDetail key={classId} />;
}

function ClassDetail() {
  const ui = useInterfaceTranslation();
  const { classId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [selectedSubject, setSelectedSubject] = useState<ClassSubject | null>(null);
  const [editingHomework, setEditingHomework] = useState(false);
  const [removingId, setRemovingId] = useState<string>();
  const queryClient = useQueryClient();
  const roster = useClassStudents(classId);
  const students = roster.data ?? [];
  const remove = useMutation({
    mutationFn: async (studentId: string) => {
      if (!classId) throw new Error('Missing class ID');
      const params = new URLSearchParams({ classId, studentId });
      const { error } = await supabase.functions.invoke(`class-students?${params}`, { method: 'DELETE' });
      if (error) throw error;
    },
    onSuccess: async () => {
      setRemovingId(undefined);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['class-students', classId] }),
        queryClient.invalidateQueries({ queryKey: teacherClassesKey }),
      ]);
    },
  });

  const classQuery = useQuery({
    queryKey: ['teacher-class', classId, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('classes')
        .select('*')
        .eq('id', classId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(classId && user),
  });

  const classInfo = classQuery.data;
  const primary = !!classInfo && classInfo.subject_id === null && isGeneralistPrimary(classInfo.country_code ?? '', classInfo.level_code ?? '');

  if (roster.isLoading || classQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (roster.isError || classQuery.isError) {
    return (
      <div role="alert" className="space-y-2">
        <p>{ui('Class details could not be loaded.')}</p>
        <Button onClick={() => navigate('/teacher/classes')}>{ui('My Classes')}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageMeta title={ui("Class Details")} description={ui("View class roster, progress, and activity.")} />
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" aria-label={ui('My Classes')} onClick={() => navigate('/teacher/classes')}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{classInfo?.name}</h1>
            <p className="text-muted-foreground">
              {students.length} {ui("students |")} {classInfo?.level_code}
            </p>
          </div>
        </div>
      </div>

      {classId && primary && <PrimaryClassSubjects key={classId} classId={classId} selected={selectedSubject} onSelect={setSelectedSubject} locked={editingHomework} />}

      {classId && <TeacherHomework key={classId + ':' + (primary ? selectedSubject?.id ?? 'all' : 'all')} classId={classId} students={students} subject={primary ? selectedSubject : null} onEditingChange={setEditingHomework} />}

      {classId && <ClassInvitation key={classId} classId={classId} />}

      {classId && <EnrollmentRequests classId={classId} />}

      {classId && <ClassAnnouncements classId={classId} />}

      {classId && <TeacherPrivateMessages classId={classId} students={students} />}


      {/* Students Table */}
      <Card>
        <CardHeader>
          <CardTitle>{ui("Class Roster")}</CardTitle>
        </CardHeader>
        <CardContent>
          {remove.isError && <p role="alert">{ui('The student could not be removed.')}</p>}
          {students.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {ui("No students enrolled yet")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{ui("Student Name")}</TableHead>
                    <TableHead>{ui("Level")}</TableHead>
                    <TableHead>{primary && selectedSubject ? ui("Subject progress") : ui("Overall Progress")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student) => (
                    <TableRow key={student.student_id}>
                      <TableCell className="font-medium">
                        {student.first_name} {student.last_name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{student.level_code || 'N/A'}</Badge>
                      </TableCell>
                      <TableCell>
                        {primary && selectedSubject ? (selectedSubject.subject_id ? <MasteryCell mastery={student.progress?.subjects?.find(subject => subject.subject_id === selectedSubject.subject_id)?.mastery_ratio} /> : <span className="text-muted-foreground">—</span>) : <MasteryCell mastery={student.progress?.overall_mastery_ratio} />}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Button variant="ghost" size="sm" onClick={() => navigate(`/teacher/students/${student.student_id}`)}>
                            {ui("View Details")}
                          </Button>
                          {removingId === student.student_id ? (
                            <>
                              <Button variant="destructive" size="sm" disabled={remove.isPending}
                                onClick={() => remove.mutate(student.student_id)}>
                                {ui('Confirm removal')}
                              </Button>
                              <Button variant="ghost" size="sm" disabled={remove.isPending}
                                onClick={() => { remove.reset(); setRemovingId(undefined); }}>
                                {ui('Cancel')}
                              </Button>
                            </>
                          ) : (
                            <Button variant="ghost" size="sm" disabled={remove.isPending}
                              onClick={() => { remove.reset(); setRemovingId(student.student_id); }}>
                              {ui('Remove student')}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MasteryCell({ mastery }: { mastery?: number }) {
  if (mastery === undefined) return <span className="text-muted-foreground">-</span>;
  
  const percent = Math.round(mastery * 100);
  return (
    <div className="flex items-center gap-2">
      <Progress value={percent} className="w-16 h-2" />
      <span className="text-sm font-medium">{percent}%</span>
    </div>
  );
}
