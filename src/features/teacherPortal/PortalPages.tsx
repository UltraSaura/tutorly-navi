import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { GuardianPrivateMessages } from './PrivateMessages';
import { teacherPortalRpc } from './portalApi';

type Announcement = { id: string; class_id: string; class_name?: string; title: string; body: string; published_at: string };

export function ClassUpdatesPage() {
  const ui = useInterfaceTranslation();
  const { childId } = useParams();
  const query = useQuery({ queryKey: ['portal-announcements', childId], queryFn: () => teacherPortalRpc<Announcement[]>('my_announcements', childId ? { child_id: childId } : {}) });
  return <main className="mx-auto max-w-3xl space-y-4 p-4 md:p-8">
    <header className="flex items-center justify-between gap-2"><h1 className="text-2xl font-bold">{ui('Class announcements')}</h1>{childId && <Button asChild variant="outline"><Link to={`/guardian/child/${childId}`}>{ui('Back to child')}</Link></Button>}</header>
    {query.isLoading && <p role="status">{ui('Loading...')}</p>}{query.isError && <p role="alert">{ui('Announcements could not be loaded.')}</p>}
    {!query.isLoading && !query.isError && !query.data?.length && <p className="text-muted-foreground">{ui('No class announcements yet.')}</p>}
    {query.data?.map(item => <Card key={item.id}><CardHeader><CardTitle>{item.title}</CardTitle><p className="text-sm text-muted-foreground">{item.class_name} · {new Date(item.published_at).toLocaleString()}</p></CardHeader><CardContent><p className="whitespace-pre-wrap">{item.body}</p></CardContent></Card>)}
  </main>;
}

export function GuardianMessagesPage() {
  const ui = useInterfaceTranslation();
  const { childId } = useParams();
  if (!childId) return <p role="alert">{ui('Child profile required.')}</p>;
  return <main className="mx-auto max-w-3xl space-y-4 p-4 md:p-8"><h1 className="text-2xl font-bold">{ui('Private messages with teacher')}</h1><Card><CardContent className="pt-6"><GuardianPrivateMessages childId={childId} /></CardContent></Card></main>;
}
