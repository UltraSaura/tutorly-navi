import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { teacherPortalRpc } from './portalApi';
import { useAuth } from '@/context/AuthContext';

type Conversation = { id: string; learner_id: string; child_name: string; guardian_name: string; last_message: string; last_at: string; unread_count: number };
type Message = { id: string; sender_id: string; body: string; created_at: string; read_at: string | null };

export function TeacherPrivateMessages({ classId, students }: { classId: string; students: Array<{ student_id: string; first_name: string; last_name: string }> }) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const client = useQueryClient();
  const [learnerId, setLearnerId] = useState('');
  const [conversationId, setConversationId] = useState('');
  const [body, setBody] = useState('');
  const conversations = useQuery({ queryKey: ['teacher-conversations', classId], queryFn: () => teacherPortalRpc<Conversation[]>('conversations', { class_id: classId }) });
  const active = conversationId || conversations.data?.[0]?.id || '';
  const messages = useQuery({ queryKey: ['teacher-messages', active], enabled: Boolean(active), queryFn: () => teacherPortalRpc<Message[]>('messages', { conversation_id: active }) });
  useEffect(() => {
    if (active && messages.data?.some(item => item.sender_id !== user?.id && !item.read_at)) void teacherPortalRpc('message_read', { conversation_id: active }).then(() => client.invalidateQueries({ queryKey: ['teacher-messages', active] }));
  }, [active, client, messages.data, user?.id]);
  const send = useMutation({
    mutationFn: () => teacherPortalRpc('send_message', { class_id: classId, conversation_id: active || undefined, learner_id: learnerId || conversations.data?.[0]?.learner_id, body }),
    onSuccess: async (result: { conversation_id?: string }) => {
      setBody(''); if (result.conversation_id) setConversationId(result.conversation_id);
      await Promise.all([client.invalidateQueries({ queryKey: ['teacher-conversations', classId] }), client.invalidateQueries({ queryKey: ['teacher-messages'] })]);
    },
  });
  return <Card><CardHeader><CardTitle>{ui('Private parent-teacher messages')}</CardTitle></CardHeader><CardContent className="space-y-3">
    {conversations.isError && <p role="alert">{ui('Conversations could not be loaded.')}</p>}
    <label className="block space-y-1 text-sm"><span>{ui('Conversation')}</span><select className="w-full rounded-md border bg-background p-2" value={active} onChange={event => setConversationId(event.target.value)}>
      <option value="">{ui('Start a conversation')}</option>{conversations.data?.map(item => <option key={item.id} value={item.id}>{item.child_name} · {item.guardian_name}{item.unread_count ? ` (${item.unread_count})` : ''}</option>)}
    </select></label>
    {!active && <label className="block space-y-1 text-sm"><span>{ui('Student')}</span><select className="w-full rounded-md border bg-background p-2" value={learnerId} onChange={event => setLearnerId(event.target.value)}><option value="">{ui('Choose a student')}</option>{students.map(s => <option key={s.student_id} value={s.student_id}>{s.first_name} {s.last_name}</option>)}</select></label>}
    {messages.isError && <p role="alert">{ui('Messages could not be loaded.')}</p>}{messages.isLoading && <p role="status">{ui('Loading...')}</p>}
    <ol className="max-h-72 space-y-2 overflow-y-auto rounded border p-3">{messages.data?.map(message => <li key={message.id} className="rounded bg-muted p-2"><p className="whitespace-pre-wrap">{message.body}</p><time className="text-xs text-muted-foreground">{new Date(message.created_at).toLocaleString()}{message.sender_id === user?.id && message.read_at ? ` · ${ui('Read')}` : ''}</time></li>)}{active && messages.data?.length === 0 && <li>{ui('No messages yet.')}</li>}</ol>
    {send.isError && <p role="alert">{ui('Message could not be sent. Check class membership and guardian access.')}</p>}
    <form className="space-y-2" onSubmit={event => { event.preventDefault(); send.mutate(); }}><Textarea aria-label={ui('Message')} maxLength={4000} required value={body} onChange={event => setBody(event.target.value)} placeholder={ui('Write a private message')} /><Button disabled={send.isPending || !body.trim() || (!active && !learnerId)}>{ui('Send message')}</Button></form>
  </CardContent></Card>;
}

export function GuardianPrivateMessages({ childId }: { childId: string }) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const client = useQueryClient();
  const [classId, setClassId] = useState('');
  const [conversationId, setConversationId] = useState('');
  const [body, setBody] = useState('');
  const classes = useQuery({ queryKey: ['guardian-classes', childId], queryFn: () => teacherPortalRpc<Array<{ id: string; name: string; teacher_name: string }>>('guardian_classes', { child_id: childId }) });
  const conversations = useQuery({ queryKey: ['guardian-conversations', childId, classId], enabled: Boolean(classId), queryFn: () => teacherPortalRpc<Conversation[]>('conversations', { class_id: classId, child_id: childId }) });
  const active = conversationId || conversations.data?.[0]?.id || '';
  const messages = useQuery({ queryKey: ['guardian-messages', active], enabled: Boolean(active), queryFn: () => teacherPortalRpc<Message[]>('messages', { conversation_id: active }) });
  useEffect(() => {
    if (active && messages.data?.some(item => item.sender_id !== user?.id && !item.read_at)) void teacherPortalRpc('message_read', { conversation_id: active }).then(() => client.invalidateQueries({ queryKey: ['guardian-messages', active] }));
  }, [active, client, messages.data, user?.id]);
  const send = useMutation({
    mutationFn: () => teacherPortalRpc('send_message', { class_id: classId, child_id: childId, conversation_id: active || undefined, body }),
    onSuccess: async (result: { conversation_id?: string }) => { setBody(''); if (result.conversation_id) setConversationId(result.conversation_id); await Promise.all([client.invalidateQueries({ queryKey: ['guardian-conversations', childId] }), client.invalidateQueries({ queryKey: ['guardian-messages'] })]); },
  });
  return <div className="space-y-4">
    <label className="block space-y-1 text-sm"><span>{ui('Class')}</span><select className="w-full rounded-md border bg-background p-2" value={classId} onChange={event => { setClassId(event.target.value); setConversationId(''); }}><option value="">{ui('Choose a class')}</option>{classes.data?.map(item => <option key={item.id} value={item.id}>{item.name} · {item.teacher_name}</option>)}</select></label>
    {classes.isError && <p role="alert">{ui('Classes could not be loaded.')}</p>}
    {classId && <>
      <label className="block space-y-1 text-sm"><span>{ui('Conversation')}</span><select className="w-full rounded-md border bg-background p-2" value={active} onChange={event => setConversationId(event.target.value)}><option value="">{ui('Start a conversation')}</option>{conversations.data?.map(item => <option key={item.id} value={item.id}>{ui('Teacher')}{item.unread_count ? ` (${item.unread_count})` : ''}</option>)}</select></label>
      {messages.isError && <p role="alert">{ui('Messages could not be loaded.')}</p>}{messages.isLoading && <p role="status">{ui('Loading...')}</p>}
      <ol className="max-h-72 space-y-2 overflow-y-auto rounded border p-3">{messages.data?.map(message => <li key={message.id} className="rounded bg-muted p-2"><p className="whitespace-pre-wrap">{message.body}</p><time className="text-xs text-muted-foreground">{new Date(message.created_at).toLocaleString()}{message.sender_id === user?.id && message.read_at ? ` · ${ui('Read')}` : ''}</time></li>)}{active && messages.data?.length === 0 && <li>{ui('No messages yet.')}</li>}</ol>
      {send.isError && <p role="alert">{ui('Message could not be sent. Check enrollment and guardian authorization.')}</p>}
      <form className="space-y-2" onSubmit={event => { event.preventDefault(); send.mutate(); }}><Textarea aria-label={ui('Message')} maxLength={4000} required value={body} onChange={event => setBody(event.target.value)} placeholder={ui('Write a private message')} /><Button disabled={send.isPending || !body.trim()}>{ui('Send message')}</Button></form>
    </>}
  </div>;
}
