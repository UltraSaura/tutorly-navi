import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { teacherPortalRpc } from './portalApi';

type Enrollment = { id: string; first_name: string; last_name: string; status: string; created_at: string };
type Announcement = { id: string; title: string; body: string; status: string; published_at: string };

export function EnrollmentRequests({ classId }: { classId: string }) {
  const ui = useInterfaceTranslation();
  const client = useQueryClient();
  const queue = useQuery({ queryKey: ['teacher-enrollment-requests', classId], queryFn: () => teacherPortalRpc<Enrollment[]>('enrollment_queue', { class_id: classId }) });
  const decide = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => teacherPortalRpc(accept ? 'enrollment_accept' : 'enrollment_refuse', { request_id: id }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['teacher-enrollment-requests', classId] }); void client.invalidateQueries({ queryKey: ['class-students', classId] }); },
  });
  return <Card><CardHeader><CardTitle>{ui('Enrollment requests')}</CardTitle></CardHeader><CardContent className="space-y-3">
    {queue.isLoading && <p role="status">{ui('Loading...')}</p>}{queue.isError && <p role="alert">{ui('Enrollment requests could not be loaded.')}</p>}
    {decide.isError && <p role="alert">{ui('The enrollment decision could not be saved.')}</p>}
    {queue.data?.length === 0 && <p className="text-muted-foreground">{ui('No enrollment requests yet.')}</p>}
    {queue.data?.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded border p-3">
      <div><p className="font-medium">{item.first_name} {item.last_name}</p><p className="text-sm text-muted-foreground">{ui(item.status)} · {new Date(item.created_at).toLocaleDateString()}</p></div>
      {item.status === 'pending' && <div className="flex gap-2"><Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: item.id, accept: true })}>{ui('Accept')}</Button><Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: item.id, accept: false })}>{ui('Refuse')}</Button></div>}
    </article>)}
  </CardContent></Card>;
}

export function ClassAnnouncements({ classId }: { classId: string }) {
  const ui = useInterfaceTranslation();
  const client = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const list = useQuery({ queryKey: ['class-announcements', classId], queryFn: () => teacherPortalRpc<Announcement[]>('announcements', { class_id: classId }) });
  const save = useMutation({
    mutationFn: (args: { action: string; input: Record<string, unknown> }) => teacherPortalRpc(args.action, args.input),
    onSuccess: () => { setTitle(''); setBody(''); void client.invalidateQueries({ queryKey: ['class-announcements', classId] }); },
  });
  return <Card><CardHeader><CardTitle>{ui('Class announcements')}</CardTitle></CardHeader><CardContent className="space-y-3">
    <form className="space-y-2" onSubmit={event => { event.preventDefault(); save.mutate({ action: 'announcement_publish', input: { class_id: classId, title, body } }); }}>
      <Input aria-label={ui('Announcement title')} maxLength={160} required value={title} onChange={event => setTitle(event.target.value)} placeholder={ui('Announcement title')} />
      <Textarea aria-label={ui('Announcement')} maxLength={6000} required value={body} onChange={event => setBody(event.target.value)} placeholder={ui('Write an announcement for this class')} />
      <Button disabled={save.isPending}>{ui('Publish announcement')}</Button>
    </form>
    {save.isError && <p role="alert">{ui('The announcement could not be saved.')}</p>}
    {list.isLoading && <p role="status">{ui('Loading...')}</p>}{list.isError && <p role="alert">{ui('Announcements could not be loaded.')}</p>}
    {list.data?.map(item => <article key={item.id} className="space-y-2 rounded border p-3"><h3 className="font-semibold">{item.title}</h3><p className="whitespace-pre-wrap">{item.body}</p><p className="text-xs text-muted-foreground">{ui(item.status)} · {new Date(item.published_at).toLocaleDateString()}</p>
      {item.status === 'published' && <div className="flex gap-2"><Button size="sm" variant="outline" disabled={save.isPending} onClick={() => { const next = window.prompt(ui('Edit announcement'), item.body); if (next !== null) save.mutate({ action: 'announcement_edit', input: { class_id: classId, id: item.id, title: item.title, body: next } }); }}>{ui('Edit')}</Button><Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ action: 'announcement_withdraw', input: { class_id: classId, id: item.id } })}>{ui('Withdraw')}</Button></div>}
    </article>)}
  </CardContent></Card>;
}
