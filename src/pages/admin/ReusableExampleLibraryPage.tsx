import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { PageMeta } from '@/components/seo/PageMeta';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type ExampleRow = {
  id: string;
  example_signature: string;
  exercise_family: string;
  teaching_method: string;
  country_code: string;
  curriculum_key: string;
  grade_level: string;
  language: string;
  difficulty_band: string;
  artifact: { similarProblem?: string; concept?: string };
  validation_status: string;
  quality_score: number;
  usage_count: number;
  pedagogical_approved_at: string | null;
};

export default function ReusableExampleLibraryPage() {
  const { hasPermission } = useAdminAuth();
  const [rows, setRows] = useState<ExampleRow[]>([]);
  const [status, setStatus] = useState('all');
  const [language, setLanguage] = useState('all');
  const [grade, setGrade] = useState('');
  const [family, setFamily] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [libraryState, setLibraryState] = useState<'loading' | 'ready' | 'not_activated' | 'error'>('loading');

  const refresh = async () => {
    setError(null);
    setLibraryState('loading');
    const query = (supabase as any).from('pedagogical_example_library').select('*').order('updated_at', { ascending: false });
    const { data, error: queryError } = await query;
    if (queryError) {
      const message = String(queryError.message ?? '');
      const missingRelation = queryError.code === '42P01' || queryError.code === 'PGRST205' || /relation .*does not exist|could not find the table/i.test(message);
      setLibraryState(missingRelation ? 'not_activated' : 'error');
      setError(message);
    } else {
      setRows((data ?? []) as ExampleRow[]);
      setLibraryState('ready');
    }
  };

  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => rows.filter((row) =>
    (status === 'all' || row.validation_status === status)
    && (language === 'all' || row.language === language)
    && (!grade || row.grade_level.toLowerCase().includes(grade.toLowerCase()))
    && (!family || row.exercise_family.toLowerCase().includes(family.toLowerCase()))
  ), [family, grade, language, rows, status]);

  const updateStatus = async (id: string, nextStatus: string) => {
    setError(null);
    const { error: updateError } = await (supabase as any).from('pedagogical_example_library').update({ validation_status: nextStatus }).eq('id', id);
    if (updateError) setError(updateError.message);
    else await refresh();
  };

  return <div className="space-y-6">
    <PageMeta title="Reusable pedagogical examples" description="Review reusable, privacy-safe Stuwy teaching examples." />
    <div><h1 className="text-3xl font-bold">Reusable pedagogical examples</h1><p className="text-muted-foreground">Technical validation and human approval are separate. Original homework is never stored in this library.</p></div>
    <Card><CardHeader><CardTitle>Filters</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-4">
      <select aria-label="Validation status" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded border bg-background px-3 py-2"><option value="all">All statuses</option><option value="technical_validated">Technically validated</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="inactive">Inactive</option></select>
      <select aria-label="Language" value={language} onChange={(event) => setLanguage(event.target.value)} className="rounded border bg-background px-3 py-2"><option value="all">All languages</option><option value="fr">French</option><option value="en">English</option></select>
      <Input aria-label="Grade" value={grade} onChange={(event) => setGrade(event.target.value)} placeholder="Grade" />
      <Input aria-label="Exercise family" value={family} onChange={(event) => setFamily(event.target.value)} placeholder="Exercise family" />
    </CardContent></Card>
    {libraryState === 'not_activated' && <Card><CardContent className="space-y-2 p-4"><Badge variant="outline">Library not activated</Badge><p className="text-sm">The reusable-example migration is not active in this environment. No generation is attempted until the reviewed migration is authorized and applied.</p></CardContent></Card>}
    {libraryState === 'error' && <p role="alert" className="rounded border border-destructive p-3 text-destructive">The reusable-example library could not be read. Check the database connection and content-review permissions. {error}</p>}
    {libraryState === 'ready' && <p className="text-sm text-muted-foreground">{rows.length} stored example{rows.length === 1 ? '' : 's'}; {filtered.length} match the current filters.</p>}
    <div className="space-y-3">{filtered.map((row) => <Card key={row.id}><CardContent className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{row.artifact?.similarProblem || row.example_signature}</p><p className="text-sm text-muted-foreground">{row.artifact?.concept || '—'}</p></div><Badge>{row.validation_status}</Badge></div>
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground"><span>{row.exercise_family}</span><span>{row.grade_level}</span><span>{row.language}</span><span>{row.curriculum_key}</span><span>Used {row.usage_count}</span></div>
      {hasPermission('content.write') && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => updateStatus(row.id, 'approved')} disabled={row.validation_status === 'approved'}>Approve</Button><Button size="sm" variant="outline" onClick={() => updateStatus(row.id, 'rejected')}>Reject</Button><Button size="sm" variant="outline" onClick={() => updateStatus(row.id, 'inactive')}>Deactivate</Button></div>}
    </CardContent></Card>)}</div>
    {libraryState === 'ready' && !filtered.length && <p className="rounded border border-dashed p-6 text-center text-muted-foreground">{rows.length ? 'No reusable examples match these filters.' : 'The library is active but contains no saved examples yet.'}</p>}
  </div>;
}
