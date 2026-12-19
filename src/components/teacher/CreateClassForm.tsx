import { formatSchoolYear, schoolYearChoices } from './schoolYears';
import ClassInvitation, { type Invitation } from './ClassInvitation';
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { classSubject, isGeneralistPrimary, useTeacherClassCurriculum } from '@/hooks/useTeacherClassCurriculum';
import { teacherClassesKey } from '@/hooks/useTeacherClasses';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const selectClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm';

export default function CreateClassForm({ onCancel }: { onCancel: () => void }) {
  const ui = useInterfaceTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [countryCode, setCountryCode] = useState('');
  const [levelCode, setLevelCode] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const curriculum = useTeacherClassCurriculum(countryCode, levelCode);
  const primary = isGeneralistPrimary(countryCode, levelCode);
  const canSubmit = curriculum.countries.isSuccess && curriculum.levels.isSuccess &&
    Boolean(curriculum.countries.data?.some(item => item.id === countryCode)) &&
    Boolean(curriculum.levels.data?.some(item => item.id === levelCode)) &&
    (primary || (curriculum.subjects.isSuccess && Boolean(curriculum.subjects.data?.some(item => item.id === subjectId))));
  const [yearChoices] = useState(() => schoolYearChoices());
  const [startYear, setStartYear] = useState(yearChoices.current);
  const create = useMutation({
    retry: false,
    mutationFn: async (body: Record<string, string | null>) => {
      const { data, error } = await supabase.functions.invoke<{ classId: string; invitation: Invitation }>('teacher-classes', {
        body: { action: 'create', ...body },
      });
      if (error || !data?.classId) throw error ?? new Error('Missing class ID');
      return data;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: teacherClassesKey }),
    gcTime: 0,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (create.isPending || !canSubmit) return;
    const fields = new FormData(event.currentTarget);
    if (!yearChoices.years.includes(startYear)) return;
    const schoolYear = formatSchoolYear(startYear);
    create.mutate({
      name: String(fields.get('name')).trim(),
      school_year: schoolYear,
      country_code: countryCode,
      level_code: levelCode,
      subject_id: classSubject(countryCode, levelCode, subjectId),
    });
  }

  if (create.data) {
    const { classId, invitation } = create.data;
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="font-medium">{ui('Class created.')}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => navigate(`/teacher/classes/${classId}`)}>{ui('Open class')}</Button>
            <Button variant="outline" onClick={onCancel}>{ui('Close')}</Button>
          </div>
        </div>
        <ClassInvitation classId={classId} initialInvitation={invitation} />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader><CardTitle>{ui('New Class')}</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={submit}>
          <fieldset disabled={create.isPending} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="class-name">{ui('Class name')}</Label>
              <Input id="class-name" name="name" required maxLength={100} pattern=".*\S.*" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="class-country">{ui('Country')}</Label>
              <select id="class-country" className={selectClass} value={countryCode} required
                disabled={!curriculum.countries.isSuccess}
                onChange={(event) => { setCountryCode(event.target.value); setLevelCode(''); setSubjectId(''); }}>
                <option value="">{ui('Select a country')}</option>
                {(curriculum.countries.data ?? []).map((country) => <option key={country.id} value={country.id}>{country.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="class-level">{ui('Level')}</Label>
              <select id="class-level" className={selectClass} value={levelCode} required disabled={!countryCode || !curriculum.levels.isSuccess}
                onChange={(event) => { setLevelCode(event.target.value); setSubjectId(''); }}>
                <option value="">{ui('Select a level')}</option>
                {(curriculum.levels.data ?? []).map((level) => <option key={level.id} value={level.id}>{level.label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="class-subject">{ui('Subject')}</Label>
              {primary ? (
                <p id="class-subject" className={selectClass}>{ui('All subjects')}</p>
              ) : (
                <select id="class-subject" className={selectClass} value={subjectId} required disabled={!levelCode || !curriculum.subjects.isSuccess}
                  onChange={(event) => setSubjectId(event.target.value)}>
                  <option value="">{ui('Select a subject')}</option>
                  {(curriculum.subjects.data ?? []).map((subject) => <option key={subject.id} value={subject.id}>{subject.label}</option>)}
                </select>
              )}
              {!primary && levelCode && curriculum.subjects.isSuccess && !curriculum.subjects.data.length &&
                <p role="status">{ui('No subject data available yet.')}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="class-year">{ui('School year')}</Label>
              <select id="class-year" className={selectClass} value={startYear} required
                onChange={event => setStartYear(Number(event.target.value))}>
                {yearChoices.years.map(year => <option key={year} value={year}>{formatSchoolYear(year)}</option>)}
              </select>
            </div>
          </fieldset>
          {(curriculum.countries.isLoading || curriculum.levels.isLoading || curriculum.subjects.isLoading) &&
            <p role="status">{ui('Loading...')}</p>}
          {(curriculum.countries.isError || curriculum.levels.isError || curriculum.subjects.isError) &&
            <div role="alert" className="space-y-2">
              <p>{ui('Class curriculum could not be loaded.')}</p>
              <Button type="button" variant="outline" onClick={() => {
                if (curriculum.countries.isError) void curriculum.countries.refetch();
                if (curriculum.levels.isError) void curriculum.levels.refetch();
                if (curriculum.subjects.isError && !primary) void curriculum.subjects.refetch();
              }}>{ui('Retry')}</Button>
            </div>}
          {create.isError && <p role="alert">{ui('The class could not be created. Please try again.')}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={create.isPending || !canSubmit}>
              {ui(create.isPending ? 'Creating class…' : 'Create Class')}
            </Button>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onCancel}>{ui('Cancel')}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
