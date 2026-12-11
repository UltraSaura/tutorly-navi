import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';
import { useFamilyProfile } from '@/context/FamilyProfileContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { supabase } from '@/integrations/supabase/client';
import { familyRpc } from '@/features/family/familyApi';
import { teacherPortalRpc } from '@/features/teacherPortal/portalApi';

type JoinResult =
  | { status: 'preview'; className: string; teacherName: string }
  | { status: 'pending' | 'accepted' | 'refused' | 'already_enrolled' | 'unavailable' };

export default function JoinClassPage() {
  const ui = useInterfaceTranslation();
  const { user, loading } = useAuth();
  const family = useFamilyProfile();
  const { hash } = useLocation();
  const queryClient = useQueryClient();
  const [code, setCode] = useState(() => hash.slice(1));
  const [child, setChild] = useState('');
  const isParent = family.isLegacyGuardian || family.activeProfile?.kind === 'parent';
  const legacyChildren = useQuery({
    queryKey: ['class-invitation-children', user?.id],
    enabled: Boolean(user && family.isLegacyGuardian),
    queryFn: async () => {
      const { data, error } = await supabase.from('guardian_child_links')
        .select('child_id, guardians!inner(user_id), children!inner(status, users!inner(first_name))')
        .eq('guardians.user_id', user!.id).eq('children.status', 'active');
      if (error) throw error;
      return data.map((row) => ({ id: row.child_id, firstName: row.children.users.first_name }));
    },
  });
  const children = family.isLegacyGuardian
    ? legacyChildren.data ?? []
    : family.children.filter((profile) => profile.available);
  const requests = useQuery({
    queryKey: ['enrollment-status', user?.id, child],
    enabled: Boolean(user && (!isParent || child)),
    queryFn: () => teacherPortalRpc<Array<{ id: string; class_name: string; status: string; created_at: string }>>('enrollment_status', isParent ? { child_id: child } : {}),
  });
  const attempt = useMutation({
    retry: false,
    mutationFn: (redeem: boolean) => familyRpc<JoinResult>('use_class_invitation', {
      invite_code: code.trim().toLowerCase(), target_child: isParent ? child : null, redeem,
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['enrollment-status', user?.id] }),
  });
  const completed = attempt.data?.status === 'pending' || attempt.data?.status === 'accepted' || attempt.data?.status === 'refused' || attempt.data?.status === 'already_enrolled';
  const preview = attempt.data?.status === 'preview' ? attempt.data : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!attempt.isPending) attempt.mutate(Boolean(preview));
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <Card>
        <CardHeader><h1 className="text-2xl font-semibold">{ui('Join a class')}</h1></CardHeader>
        <CardContent className="space-y-4">
          {loading && <p role="status">{ui('Loading...')}</p>}
          {!loading && !user && (
            <Button asChild><Link to="/auth" state={{ returnTo: `/join-class${hash}` }}>{ui('Sign In')}</Link></Button>
          )}
          {user && completed && (
            <>
              <p role="status">{ui(({ pending: 'Enrollment request pending.', accepted: 'Enrollment request accepted.', refused: 'Enrollment request refused.', already_enrolled: 'Already enrolled in this class.' } as Record<string, string>)[attempt.data?.status ?? ''] ?? 'Request status')}</p>
              <Button asChild><Link to={isParent ? '/guardian/children' : '/learning'}>{ui('Done')}</Link></Button>
            </>
          )}
          {user && !completed && (
            <form className="space-y-4" onSubmit={submit}>
              <fieldset disabled={attempt.isPending} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="join-code">{ui('Invitation code')}</Label>
                  <Input id="join-code" required value={code} autoComplete="off" autoCapitalize="off"
                    spellCheck={false} maxLength={12} pattern="[A-HJ-NP-Z2-9]{12}" onChange={(event) => { attempt.reset(); setCode(event.target.value.toUpperCase()); }} />
                </div>
                {isParent && (
                  <div className="space-y-2">
                    <Label htmlFor="join-child">{ui('Choose a linked child')}</Label>
                    <select id="join-child" className="w-full rounded-md border border-input bg-background px-3 py-2"
                      required value={child} onChange={(event) => { attempt.reset(); setChild(event.target.value); }}>
                      <option value="">{ui('Choose a linked child')}</option>
                      {children.map((profile) => <option key={profile.id} value={profile.id}>{profile.firstName || ui('family.child')}</option>)}
                    </select>
                    {legacyChildren.isLoading && <p role="status">{ui('Loading...')}</p>}
                    {legacyChildren.isError && <p role="alert">{ui('Linked children could not be loaded.')}</p>}
                    {!legacyChildren.isLoading && !legacyChildren.isError && children.length === 0 && <p>{ui('family.noChildren')}</p>}
                  </div>
                )}
                {preview && <div role="status"><p className="font-semibold">{preview.className}</p><p>{preview.teacherName}</p></div>}
                {attempt.isError || attempt.data?.status === 'unavailable'
                  ? <p role="alert">{ui('This invitation is unavailable. Check the code or try again later.')}</p>
                  : null}
                <Button type="submit" disabled={!code.trim() || (isParent && !child)}>
                  {ui(attempt.isPending ? 'Loading...' : preview ? 'Request to join class' : 'Check invitation')}
                </Button>
              </fieldset>
            </form>
          )}
          {user && <section aria-label={ui('Enrollment request status')} className="space-y-2 border-t pt-4">
            <h2 className="font-semibold">{ui('Your enrollment requests')}</h2>
            {requests.isLoading && <p role="status">{ui('Loading...')}</p>}
            {requests.isError && <p role="alert">{ui('Request status could not be loaded.')}</p>}
            {requests.data?.length === 0 && <p className="text-sm text-muted-foreground">{ui('No enrollment requests yet.')}</p>}
            {requests.data?.map(item => <p key={item.id} className="rounded border p-2 text-sm"><span className="font-medium">{item.class_name}</span> · {ui(item.status)} <time className="text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</time></p>)}
          </section>}
        </CardContent>
      </Card>
    </main>
  );
}
