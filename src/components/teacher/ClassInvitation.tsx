import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { familyRpc } from '@/features/family/familyApi';

export type Invitation = { code: string | null; expiresAt: string | null };

export default function ClassInvitation({ classId, initialInvitation }: { classId: string; initialInvitation?: Invitation }) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['class-invitation', classId, user?.id];
  const [code, setCode] = useState<string | null>(initialInvitation?.code ?? null);
  const [notice, setNotice] = useState<'copied' | 'copy-error' | null>(null);
  const invitation = useQuery({
    queryKey,
    initialData: initialInvitation && { code: null, expiresAt: initialInvitation.expiresAt },
    queryFn: () => familyRpc<Invitation>('manage_class_invitation', { target_class: classId, action: 'status' }),
  });
  const manage = useMutation({
    retry: false,
    mutationFn: (action: 'rotate' | 'revoke') =>
      familyRpc<Invitation>('manage_class_invitation', { target_class: classId, action }),
    onMutate: () => setNotice(null),
    onSuccess: ({ code: newCode, expiresAt }) => {
      queryClient.setQueryData(queryKey, { code: null, expiresAt });
      setCode(newCode);
    },
  });
  const link = code ? new URL(`/join-class#${code}`, window.location.origin).href : null;
  const expiresAt = invitation.data?.expiresAt;

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('copied');
    } catch {
      setNotice('copy-error');
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle>{ui('Class invitation')}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {invitation.isLoading && <p role="status">{ui('Loading...')}</p>}
        {invitation.isError && <p role="alert">{ui('Invitation status could not be loaded.')}</p>}
        {manage.isError && <p role="alert">{ui('The invitation could not be updated.')}</p>}
        {expiresAt && (
          <p>{ui('Invitation expires {{date}}.', { date: new Intl.DateTimeFormat(document.documentElement.lang || undefined).format(new Date(expiresAt)) })}</p>
        )}
        {link && code && (
          <div className="space-y-2">
            <code className="block break-all select-all">{code}</code>
            <a className="block break-all underline" href={link}>{link}</a>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void copy(code)}>{ui('Copy code')}</Button>
              <Button variant="outline" onClick={() => void copy(link)}>{ui('Copy link')}</Button>
            </div>
          </div>
        )}
        {notice === 'copied' && <p role="status">{ui('Copied.')}</p>}
        {notice === 'copy-error' && <p role="alert">{ui('Select the code or link to copy it manually.')}</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={manage.isPending || invitation.isLoading || invitation.isError} onClick={() => manage.mutate('rotate')}>
            {ui(expiresAt ? 'Replace invitation code' : 'Generate invitation code')}
          </Button>
          {expiresAt && (
            <Button variant="outline" disabled={manage.isPending} onClick={() => manage.mutate('revoke')}>
              {ui('Revoke invitation')}
            </Button>
          )}
          {invitation.isError && <Button variant="outline" onClick={() => void invitation.refetch()}>{ui('Retry')}</Button>}
        </div>
        {expiresAt && !code && <p>{ui('Replace the invitation to get a new shareable code and link.')}</p>}
      </CardContent>
    </Card>
  );
}
