import ClassInvitation, { type Invitation } from './ClassInvitation';
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { useCurriculumSelector } from '@/hooks/useCurriculumSelector';
import { SCHOOL_LEVELS } from '@/domain/schoolLevels';
import { teacherClassesKey } from '@/hooks/useTeacherClasses';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const selectClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm';
const currentDate = new Date();
const currentSchoolYearStart = currentDate.getFullYear() - (currentDate.getMonth() < 8 ? 1 : 0);
const schoolYears = Array.from({ length: 6 }, (_, index) => {
  const start = currentSchoolYearStart - 2 + index;
  return `${start}-${start + 1}`;
});
const currentSchoolYear = `${currentSchoolYearStart}-${currentSchoolYearStart + 1}`;
const generalistPrimaryLevels = SCHOOL_LEVELS.slice(0, 5).map(({ code, labelFr }) => ({ id: code, label: labelFr }));
const generalistPrimaryLevelIds = new Set(generalistPrimaryLevels.map((level) => level.id));

export default function CreateClassForm({ onCancel }: { onCancel: () => void }) {
  const ui = useInterfaceTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const curriculum = useCurriculumSelector();
  const { countryCode, levelCode, subjectId } = curriculum.selection;
  const levels = countryCode.toLowerCase() === 'fr'
    ? [
        ...generalistPrimaryLevels.map((primary) =>
          curriculum.levels.find((level) => level.id.toLowerCase() === primary.id) ?? primary
        ),
        ...curriculum.levels.filter((level) => !generalistPrimaryLevelIds.has(level.id.toLowerCase())),
      ]
    : curriculum.levels;
  const generalistPrimary = countryCode.toLowerCase() === 'fr' && ['cp', 'ce1', 'ce2', 'cm1', 'cm2'].includes(levelCode.toLowerCase());
  const [yearError, setYearError] = useState(false);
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
    if (create.isPending || !countryCode || !levelCode || (!generalistPrimary && !subjectId)) return;
    const fields = new FormData(event.currentTarget);
    const schoolYear = String(fields.get('school_year')).trim();
    const [start, end] = schoolYear.split('-').map(Number);
    const validYear = /^20\d{2}-20\d{2}$/.test(schoolYear) && end === start + 1;
    setYearError(!validYear);
    if (!validYear) return;
    create.mutate({
      name: String(fields.get('name')).trim(),
      school_year: schoolYear,
      country_code: countryCode,
      level_code: levelCode,
      subject_id: generalistPrimary ? null : subjectId,
    });
  }

  if (create.data) {
    const { classId, invitation } = create.data;
    return (
      <div className="space-y-3">
        <p role="status">{ui('Class created.')}</p>
        <ClassInvitation classId={classId} initialInvitation={invitation} />
        <Button onClick={() => navigate(`/teacher/classes/${classId}`)}>{ui('Open class')}</Button>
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
                onChange={(event) => curriculum.setCountry(event.target.value)}>
                <option value="">{ui('Select a country')}</option>
                {curriculum.countries.map((country) => <option key={country.id} value={country.id}>{country.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="class-level">{ui('Level')}</Label>
              <select id="class-level" className={selectClass} value={levelCode} required disabled={!countryCode}
                onChange={(event) => curriculum.setLevel(event.target.value)}>
                <option value="">{ui('Select a level')}</option>
                {levels.map((level) => <option key={level.id} value={level.id}>{level.label}</option>)}
              </select>
            </div>
            {!generalistPrimary ? <div className="space-y-2">
              <Label htmlFor="class-subject">{ui('Subject')}</Label>
              <select id="class-subject" className={selectClass} value={subjectId} required disabled={!levelCode}
                onChange={(event) => curriculum.setSubject(event.target.value)}>
                <option value="">{ui('Select a subject')}</option>
                {curriculum.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.label}</option>)}
              </select>
            </div> : <p className="sm:col-span-2 rounded-md bg-muted p-3 text-sm text-muted-foreground" role="note">
              {ui('For primary classes through CM2, teachers can cover all subjects. Choose a subject separately for each homework assignment.')}
            </p>}
            <div className="space-y-2">
              <Label htmlFor="class-year">{ui('School year')}</Label>
              <select id="class-year" name="school_year" className={selectClass} required defaultValue={currentSchoolYear}
                aria-invalid={yearError} aria-describedby={yearError ? 'class-year-error' : undefined}
                onChange={() => setYearError(false)}>
                {schoolYears.map((schoolYear) => <option key={schoolYear} value={schoolYear}>{schoolYear}</option>)}
              </select>
              {yearError && <p id="class-year-error" role="alert">{ui('Enter two consecutive years, such as 2026-2027.')}</p>}
            </div>
          </fieldset>
          {create.isError && <p role="alert">{ui('The class could not be created. Please try again.')}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={create.isPending || (!generalistPrimary && !subjectId)}>
              {ui(create.isPending ? 'Creating class…' : 'Create Class')}
            </Button>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onCancel}>{ui('Cancel')}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
