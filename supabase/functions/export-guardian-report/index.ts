import { requireParent } from '../_shared/family-access.ts';
import { buildGuardianProgressCsv } from '../_shared/csv-export.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-family-grant',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    await requireParent(req);
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader, 'x-family-grant': req.headers.get('x-family-grant') ?? '' } } }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      throw new Error('Not authenticated');
    }

    const body = await req.json();
    const childId = body?.childId;
    const format = body?.format ?? 'csv';
    if (typeof childId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(childId)) {
      throw new Error('Invalid child identifier');
    }
    if (format !== 'csv') throw new Error('Unsupported format');

    // Get guardian data
    const { data: guardian } = await supabase
      .from('guardians')
      .select('id')
      .eq('user_id', user.id)
      .single();

    if (!guardian) {
      throw new Error('Not a guardian');
    }

    // Verify guardian has access to this child
    const { data: link } = await supabase
      .from('guardian_child_links')
      .select('child_id')
      .eq('guardian_id', guardian.id)
      .eq('child_id', childId)
      .single();

    if (!link) {
      throw new Error('No access to this child');
    }

    // Get child info
    const { data: child, error: childError } = await supabase
      .from('children')
      .select('id, user_id, users!inner(id, first_name, last_name, level)')
      .eq('id', childId)
      .single();
    if (childError || !child) throw new Error('Unable to load authorized child profile');

    // Export only the fields needed for the guardian progress report.
    const { data: exercises, error: exerciseError } = await supabase
      .from('exercise_history')
      .select('created_at,subject_id,exercise_content,is_correct,attempts_count,time_spent_seconds')
      .eq('user_id', child.user_id)
      .order('created_at', { ascending: false });
    if (exerciseError) throw new Error('Unable to load authorized exercise history');

    const profile = child.users as { first_name: string | null; last_name: string | null; level: string | null };
    const csv = buildGuardianProgressCsv({ firstName: profile.first_name, lastName: profile.last_name, grade: profile.level }, (exercises ?? []).map(exercise => ({
      createdAt: exercise.created_at,
      subject: exercise.subject_id,
      content: exercise.exercise_content,
      isCorrect: exercise.is_correct,
      attempts: exercise.attempts_count,
      seconds: exercise.time_spent_seconds,
    })));
    return new Response(csv, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="child-report-${childId}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Error generating report:', error);
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});

