import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { BookOpen, Plus } from 'lucide-react';
import { classSubjectsKey, classSubjectsRpc, type ClassSubject, type ClassSubjectCatalog, type SubjectAction } from '@/features/teacherPortal/classSubjects';

export function PrimaryClassSubjects({ classId, selected, onSelect, locked }: {
  classId: string;
  selected: ClassSubject | null;
  onSelect: (subject: ClassSubject | null) => void;
  locked: boolean;
}) {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const client = useQueryClient();
  const key = classSubjectsKey(classId, user?.id);
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState<'curriculum' | 'custom'>('curriculum');
  const [subject, setSubject] = useState('');
  const [name, setName] = useState('');
  const catalog = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    queryFn: () => classSubjectsRpc<ClassSubjectCatalog>(classId, 'list'),
  });
  const change = useMutation({
    retry: false,
    mutationFn: ({ action, ...input }: SubjectAction) => classSubjectsRpc(classId, action, input),
    onSuccess: async (_, action) => {
      if (action.action === 'archive' && selected?.id === action.workspace_id) onSelect(null);
      setAdding(false);
      setName('');
      setSubject('');
      await client.invalidateQueries({ queryKey: key });
    },
  });
  const active = catalog.data?.subjects.filter(item => !item.archived) ?? [];
  const archived = catalog.data?.subjects.filter(item => item.archived) ?? [];
  const available = catalog.data?.available ?? [];
  const disabled = locked || change.isPending;

  function add(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    if (mode === 'curriculum' && available.some(item => item.id === subject)) change.mutate({ action: 'add_curriculum', subject_id: subject });
    if (mode === 'custom' && name.trim()) change.mutate({ action: 'add_custom', name: name.trim() });
  }

  return <Card>
    <CardHeader><CardTitle>{ui('Class subjects')}</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">{ui('Every subject shares the same class roster and invitation.')}</p>
      {catalog.isLoading && <p role="status">{ui('Loading...')}</p>}
      {catalog.isError && <div role="alert" className="space-y-2"><p>{ui('Class subjects could not be loaded.')}</p><Button variant="outline" onClick={() => void catalog.refetch()}>{ui('Retry')}</Button></div>}
      {catalog.isSuccess && <>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={disabled} onClick={() => { setAdding(!adding); change.reset(); }}><Plus className="mr-2 h-4 w-4"/>{ui('Add subject')}</Button>
          {!!available.length && <Button type="button" variant="outline" disabled={disabled} onClick={() => change.mutate({ action: 'add_all' })}>{ui('Add all curriculum subjects')}</Button>}
        </div>
        {adding && <form className="space-y-3 rounded-md border p-3" onSubmit={add}>
          <fieldset disabled={disabled} className="space-y-3">
            <label className="block">{ui('Subject type')}
              <select aria-label={ui('Subject type')} className="block w-full rounded-md border bg-background p-2" value={mode} onChange={event => { setMode(event.target.value as typeof mode); setSubject(''); setName(''); change.reset(); }}>
                <option value="curriculum">{ui('Curriculum subject')}</option>
                <option value="custom">{ui('Custom subject')}</option>
              </select>
            </label>
            {mode === 'curriculum' ? <label className="block">{ui('Subject')}
              <select aria-label={ui('Subject')} required className="block w-full rounded-md border bg-background p-2" value={subject} onChange={event => setSubject(event.target.value)}>
                <option value="">{ui('Select a subject')}</option>
                {available.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              {!available.length && <span className="text-sm text-muted-foreground">{ui('All available curriculum subjects have been added.')}</span>}
            </label> : <label className="block">{ui('Subject name')}<Input aria-label={ui('Subject name')} required maxLength={80} value={name} onChange={event => setName(event.target.value)}/><span className="text-sm text-muted-foreground">{ui('Custom subjects are private to this class and do not change the official curriculum.')}</span></label>}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button disabled={disabled || (mode === 'curriculum' ? !available.some(item => item.id === subject) : !name.trim())}>{ui('Add subject')}</Button>
            <Button type="button" disabled={disabled} variant="outline" onClick={() => setAdding(false)}>{ui('Cancel')}</Button>
          </div>
        </form>}
        {change.isError && <p role="alert">{ui('The subject could not be updated. Check its name or curriculum availability.')}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Button variant={!selected ? 'default' : 'outline'} className="h-auto min-h-12 whitespace-normal" disabled={locked} onClick={() => onSelect(null)}>{ui('All class homework')}</Button>
          {active.map(item => <div key={item.id} className={`flex min-w-0 items-center gap-2 rounded-md border p-2 ${selected?.id === item.id ? 'border-primary bg-primary/5' : ''}`}>
            <Button type="button" aria-pressed={selected?.id === item.id} variant="ghost" className="h-auto flex-1 justify-start whitespace-normal text-left" disabled={locked} onClick={() => onSelect(item)}><BookOpen className="mr-2 h-4 w-4 shrink-0"/><span className="min-w-0 break-words">{item.name}{!item.subject_id && <span className="block text-xs text-muted-foreground">{ui('Custom subject')}</span>}</span></Button>
            <Button type="button" variant="ghost" size="sm" disabled={disabled} aria-label={ui('Archive subject') + ': ' + item.name} onClick={() => { if (window.confirm(ui('Archive this subject? Existing homework will be kept.'))) change.mutate({ action: 'archive', workspace_id: item.id }); }}>{ui('Archive')}</Button>
          </div>)}
        </div>
        {!active.length && <p className="text-sm text-muted-foreground">{ui('Add subjects to organize homework within this class.')}</p>}
        {!!archived.length && <details><summary className="cursor-pointer text-sm">{ui('Archived subjects')}</summary><ul className="mt-2 space-y-2">{archived.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2"><span className="break-all">{item.name}</span><Button variant="outline" size="sm" disabled={disabled} onClick={() => change.mutate({ action: 'restore', workspace_id: item.id })}>{ui('Restore')}</Button></li>)}</ul></details>}
        {locked && <p role="status" className="text-sm">{ui('Finish editing homework before changing subjects.')}</p>}
      </>}
    </CardContent>
  </Card>;
}
