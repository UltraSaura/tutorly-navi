import { supabase } from '@/integrations/supabase/client';

// These additive RPCs are available after the review-editing migration.
export async function teacherReviewRpc<T>(name: string, args: Record<string, unknown>) {
  const client = supabase as unknown as {
    rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: T | null; error: { code?: string } | null }>;
  };
  return await client.rpc(name, args);
}
