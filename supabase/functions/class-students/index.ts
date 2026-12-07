import { familyClient, familyCorsHeaders, requireParent } from '../_shared/family-access.ts';

const corsHeaders = { ...familyCorsHeaders, 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  let access: Awaited<ReturnType<typeof familyClient>>;
  try {
    access = await familyClient(req);
    if (access.isFamily) await requireParent(req);
  } catch {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });
  }

  const { client: supabase, user } = access;
  try {
    const url = new URL(req.url);
    const classId = url.searchParams.get('classId');

    if (!classId) {
      return new Response(
        JSON.stringify({ error: 'Missing classId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify teacher owns this class
    const { data: isTeacher, error: roleError } = await supabase.rpc('has_role', {
      _user_id: user.id,
      _role: 'teacher',
    });
    if (roleError) throw roleError;

    const { data: classData, error: classError } = await supabase
      .from('classes')
      .select('teacher_id, teachers!inner(user_id)')
      .eq('id', classId)
      .maybeSingle();
    if (classError) throw classError;

    const teacherData = classData?.teachers as { user_id: string } | undefined;
    if (!isTeacher || !classData || teacherData?.user_id !== user.id) {
      return new Response(
        JSON.stringify({ error: 'Forbidden' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (req.method === 'DELETE') {
      const studentId = url.searchParams.get('studentId');
      if (!studentId || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(studentId)) {
        return Response.json({ error: 'Invalid student' }, { status: 400, headers: corsHeaders });
      }
      const { error } = await supabase.from('class_student_links').delete()
        .eq('class_id', classId).eq('student_id', studentId);
      if (error) throw error;
      return Response.json({ ok: true }, { headers: corsHeaders });
    }
    if (req.method !== 'POST' && req.method !== 'GET') {
      return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders });
    }

    const { data: roster, error: rosterError } = await supabase.rpc('teacher_class_roster', {
      target_class: classId,
    });
    if (rosterError) throw rosterError;

    const studentsWithProgress = await Promise.all(
      (roster as RosterEntry[]).map(async (student) => ({
        ...student,
        progress: await getStudentCurriculumProgress(supabase, student),
      }))
    );

    return new Response(
      JSON.stringify({ students: studentsWithProgress }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[class-students] Error:', error);
    return new Response(
      JSON.stringify({ error: 'Roster request failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

type RosterEntry = {
  student_id: string;
  first_name: string;
  last_name: string;
  level_code: string | null;
  country_code: string | null;
  enrolled_at: string;
};

async function getStudentCurriculumProgress(supabase: Awaited<ReturnType<typeof familyClient>>['client'], student: RosterEntry) {
  const studentId = student.student_id;
  if (!student.country_code || !student.level_code) return null;

  const { data: topics } = await supabase
    .from('topics')
    .select(`
      learning_categories(subjects(id, name, color_scheme)),
      topic_objective_links(objective_id)
    `)
    .eq('curriculum_country_code', student.country_code)
    .eq('curriculum_level_code', student.level_code)
    .eq('is_active', true);

  if (!topics?.length) return null;

  type Topic = {
    learning_categories: { subjects: { id: string; name: string; color_scheme: string | null } | null } | null;
    topic_objective_links: { objective_id: string }[];
  };
  const subjectObjectivesMap = new Map<string, {
    subject_id: string;
    subject_name: string;
    subject_color: string | null;
    objective_ids: Set<string>;
  }>();

  (topics as unknown as Topic[]).forEach((topic) => {
    const subject = topic.learning_categories?.subjects;
    if (!subject) return;

    if (!subjectObjectivesMap.has(subject.id)) {
      subjectObjectivesMap.set(subject.id, {
        subject_id: subject.id,
        subject_name: subject.name,
        subject_color: subject.color_scheme,
        objective_ids: new Set<string>(),
      });
    }

    const subjectData = subjectObjectivesMap.get(subject.id);
    topic.topic_objective_links?.forEach((to) => {
      subjectData?.objective_ids.add(to.objective_id);
    });
  });

  const allObjectiveIds = Array.from(
    new Set(
      Array.from(subjectObjectivesMap.values())
        .flatMap((s) => Array.from(s.objective_ids))
    )
  );

  if (!allObjectiveIds.length) return null;

  const { data: masteryRecords } = await supabase
    .from('objective_mastery')
    .select('objective_id, status')
    .eq('student_id', studentId)
    .in('objective_id', allObjectiveIds);

  if (!masteryRecords?.length) return null;

  const masteryMap = new Map(
    (masteryRecords || []).map((m) => [m.objective_id, m.status])
  );

  const subjects = Array.from(subjectObjectivesMap.values()).map((subjectData) => {
    const objectiveIds = Array.from(subjectData.objective_ids);
    const totalObjectives = objectiveIds.length;
    
    const masteredCount = objectiveIds.filter(
      (id) => masteryMap.get(id) === 'mastered'
    ).length;
    
    const inProgressCount = objectiveIds.filter(
      (id) => masteryMap.get(id) === 'in_progress'
    ).length;

    return {
      subject_id: subjectData.subject_id,
      subject_name: subjectData.subject_name,
      subject_color: subjectData.subject_color,
      total_objectives: totalObjectives,
      mastered_objectives: masteredCount,
      in_progress_objectives: inProgressCount,
      mastery_ratio: totalObjectives > 0 ? masteredCount / totalObjectives : 0,
    };
  });

  const totalObjectivesAll = subjects.reduce((sum, s) => sum + s.total_objectives, 0);
  const masteredObjectivesAll = subjects.reduce((sum, s) => sum + s.mastered_objectives, 0);

  return {
    student_id: studentId,
    student_name: `${student.first_name} ${student.last_name}`,
    country_code: student.country_code,
    level_code: student.level_code,
    subjects,
    overall_mastery_ratio: totalObjectivesAll > 0 ? masteredObjectivesAll / totalObjectivesAll : 0,
  };
}
