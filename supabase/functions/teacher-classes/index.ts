import { familyCorsHeaders, familyClient, requireParent } from '../_shared/family-access.ts';
import { parseClassInput } from './class-input.ts';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...familyCorsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: familyCorsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let access: Awaited<ReturnType<typeof familyClient>>;
  try {
    access = await familyClient(req);
    if (access.isFamily) await requireParent(req);
  } catch {
    return json({ error: 'Unauthorized' }, 401);
  }

  const { client, user } = access;
  try {
    const [role, teacher] = await Promise.all([
      client.rpc('has_role', { _user_id: user.id, _role: 'teacher' }),
      client.from('teachers').select('id').eq('user_id', user.id).maybeSingle(),
    ]);
    if (role.error || teacher.error) throw role.error ?? teacher.error;
    if (!role.data || !teacher.data) return json({ error: 'Teacher access required' }, 403);

    let body;
    try {
      body = req.body ? await req.json() : {};
    } catch {
      return json({ error: 'Invalid request' }, 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json({ error: 'Invalid request' }, 400);
    }

    if (body.action === 'create') {
      const input = parseClassInput(body);
      if (!input) return json({ error: 'Invalid class fields' }, 400);

      const { data, error } = await client.rpc('create_teacher_class', {
        class_name: input.name,
        class_country: input.country_code,
        class_level: input.level_code,
        class_subject: input.subject_id,
        class_year: input.school_year,
      });
      if (error?.code === '22023') return json({ error: 'Invalid curriculum selection' }, 400);
      if (error) throw error;
      return json(data, 201);
    }

    if (body.action !== undefined && body.action !== 'list') {
      return json({ error: 'Invalid action' }, 400);
    }
    const [classes, students] = await Promise.all([
      client.from('classes').select('*, class_student_links(count)')
        .eq('teacher_id', teacher.data.id).order('name'),
      client.rpc('teacher_unique_student_count'),
    ]);
    if (classes.error || students.error) throw classes.error ?? students.error;

    return json({
      classes: classes.data.map(({ class_student_links, ...row }) => ({
        ...row,
        student_count: class_student_links[0]?.count ?? 0,
      })),
      totalStudents: students.data,
    });
  } catch (error) {
    console.error('[teacher-classes]', error);
    return json({ error: 'Class request failed' }, 500);
  }
});
