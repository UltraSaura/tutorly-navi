import { supabase } from '@/integrations/supabase/client';

export async function teacherPortalRpc<T>(action: string, input: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc('teacher_portal_rpc' as never, { action, input } as never);
  if (error) throw error;
  return data as T;
}
