import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { familyCorsHeaders } from '../_shared/family-access.ts';
import { requireAdminPermission } from '../_shared/admin-access.ts';

const headers = { ...familyCorsHeaders, 'Content-Type': 'application/json' };

function serviceClient() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function base64Url(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers });
  try {
    await requireAdminPermission(req, 'content.read');
    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    const service = serviceClient();

    if (action === 'list') {
      const { data, error } = await service
        .from('teacher_review_share_tokens')
        .select('token_hash, created_at, expires_at, revoked_at, can_edit')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return new Response(JSON.stringify({ links: (data ?? []).map((row) => ({ shareId: row.token_hash, createdAt: row.created_at, expiresAt: row.expires_at, revokedAt: row.revoked_at, canEdit: row.can_edit })) }), { headers });
    }

    if (action === 'enable_editing') {
      await requireAdminPermission(req, 'content.write');
      const shareId = typeof body?.shareId === 'string' ? body.shareId : '';
      if (!/^[a-f0-9]{64}$/.test(shareId)) return new Response(JSON.stringify({ error: 'invalid_share_id' }), { status: 400, headers });
      const { data, error } = await service.rpc('enable_teacher_review_share_editing', { p_hash: shareId });
      if (error) throw error;
      if (data !== true) return new Response(JSON.stringify({ error: 'share_unavailable' }), { status: 409, headers });
      return new Response(JSON.stringify({ ok: true }), { headers });
    }

    if (action === 'revoke') {
      const shareId = typeof body?.shareId === 'string' ? body.shareId : '';
      if (!/^[a-f0-9]{64}$/.test(shareId)) return new Response(JSON.stringify({ error: 'invalid_share_id' }), { status: 400, headers });
      const { error } = await service.from('teacher_review_share_tokens').update({ revoked_at: new Date().toISOString() }).eq('token_hash', shareId).is('revoked_at', null);
      if (error) throw error;
      return new Response(JSON.stringify({ ok: true }), { headers });
    }

    if (action === 'create') {
      const canEdit = body?.canEdit === true;
      if (canEdit) await requireAdminPermission(req, 'content.write');
      const requestedDays = Number(body?.expiresInDays ?? 30);
      const expiresInDays = Number.isFinite(requestedDays) ? Math.min(90, Math.max(1, Math.floor(requestedDays))) : 30;
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const token = base64Url(bytes);
      const tokenHash = await sha256(token);
      const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
      let data;
      if (canEdit) {
        const result = await service.rpc('create_editable_teacher_review_share', { p_hash: tokenHash, p_expires_at: expiresAt });
        if (result.error || !result.data?.[0]) throw result.error ?? new Error('share creation failed');
        data = result.data[0];
      } else {
        const result = await service.from('teacher_review_share_tokens').insert({ token_hash: tokenHash, expires_at: expiresAt }).select('token_hash, created_at, expires_at').single();
        if (result.error) throw result.error;
        data = result.data;
      }
      return new Response(JSON.stringify({ token, shareId: data.token_hash, createdAt: data.created_at, expiresAt: data.expires_at }), { headers });
    }

    return new Response(JSON.stringify({ error: 'unknown_action' }), { status: 400, headers });
  } catch {
    return new Response(JSON.stringify({ error: 'teacher_review_share_forbidden' }), { status: 403, headers });
  }
});

